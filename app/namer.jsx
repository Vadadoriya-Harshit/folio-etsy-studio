"use client";
import { useRef, useState } from "react";
import { Zip, ZipPassThrough } from "fflate";
import { FolderUp, Download, Wand2, Trash2 } from "lucide-react";
import { collect, dropped } from "../lib/folders";
import { buildName, uniqueNames, safeName, STONES } from "../lib/namer.js";

// 640 px copy of a photo for the AI: small, so each folder is named in a couple of seconds
async function thumb(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    return await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.75));
  } catch {
    return file;
  }
}
const mb = (n) => (n / 1048576).toFixed(1) + " MB";

export default function Namer({ api, visible }) {
  const [rows, setRows] = useState([]),
    [stone, setStone] = useState(""),
    [weight, setWeight] = useState(true),
    [busy, setBusy] = useState(""),
    [note, setNote] = useState(""),
    [over, setOver] = useState(false),
    [together, setTogether] = useState(false),
    [q, setQ] = useState(""),
    [show, setShow] = useState("all"),
    folder = useRef(null),
    zip = useRef(null),
    pics = useRef(null);

  // loose photos: each one is its own product, or all of them are one product when "together" is ticked
  async function addPhotos(files) {
    const list = files.filter((f) => /\.(png|jpe?g|jfif|webp)$/i.test(f.name));
    const skipped = files.length - list.length;
    if (!list.length) return setNote("Choose JPG, PNG or WEBP photos.");
    if (skipped) setNote(skipped + " files were not JPG, PNG or WEBP photos and were left out.");
    await add(together ? [] : list, together ? list : null);
  }
  async function add(input, joined = null) {
    if (!joined) setNote("");
    try {
      const found = joined
        ? [{ path: "Product " + (rows.length + 1), images: joined, ignored: [], error: "" }]
        : await collect(await input);
      setRows((old) => [
        ...old,
        ...found.filter((p) => !old.some((o) => o.path === p.path)).map((p, i) => ({
          id: Date.now() + "-" + i + "-" + p.path,
          path: p.path.split("/").pop(),
          images: p.images,
          video: p.video,
          pdf: p.pdf,
          skipped: p.ignored || [],
          error: p.error,
          name: "",
          ai: null,
          state: p.error ? "error" : "new",
          msg: p.error || "",
          keep: true,
        })),
      ]);
    } catch (e) {
      setNote(e.message);
    }
  }
  const patch = (id, p) => setRows((old) => old.map((r) => (r.id === id ? { ...r, ...p } : r)));
  // the name follows the stone and weight choices, unless the seller typed their own name
  const nameOf = (r) => (r.typed ? r.name : r.ai ? buildName(r.ai, { stone, weight }) : r.name);

  async function analyse() {
    const todo = rows.filter((r) => r.keep && !r.error && !r.ai);
    if (!todo.length) return setNote("Add folders first, or every folder is already named.");
    let done = 0;
    setBusy("Reading photos 0 of " + todo.length);
    const queue = [...todo];
    async function lane() {
      while (queue.length) {
        const r = queue.shift();
        patch(r.id, { state: "work", msg: "" });
        try {
          const first = [...r.images].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })).slice(0, 2);
          const body = new FormData();
          for (const f of first) body.append("images", await thumb(f), "p.jpg");
          // Gemini limits are per minute: wait and retry quietly before showing an error
          let ai = null, last = null;
          for (let t = 0; t < 4 && !ai; t++) {
            if (t) {
              patch(r.id, { msg: "Waiting for Gemini, try " + (t + 1) + " of 4…" });
              await new Promise((ok) => setTimeout(ok, [0, 6000, 15000, 30000][t]));
            }
            try {
              ai = await api("name-folder", body);
            } catch (e) {
              last = e;
              if (!/busy|limit|could not|no usable|timed out|fetch|network/i.test(e.message || "")) break;
            }
          }
          if (!ai) throw last || new Error("Gemini could not name this folder.");
          patch(r.id, { ai, state: "done", msg: "" });
        } catch (e) {
          patch(r.id, { state: "error", msg: e.message + " Press Name the folders to retry the failed ones." });
        }
        setBusy("Reading photos " + ++done + " of " + todo.length);
      }
    }
    await Promise.all([lane(), lane()]);
    setBusy("");
  }

  const tone = (r) => (r.state === "error" ? "bad" : r.state === "work" ? "work" : r.ai || r.typed ? "ready" : "new");
  const shown = rows.filter((r) => {
    const t = q.trim().toLowerCase();
    if (t && !(r.path + " " + nameOf(r)).toLowerCase().includes(t)) return false;
    if (show === "all") return true;
    if (show === "selected") return r.keep;
    if (show === "unselected") return !r.keep;
    if (show === "ready") return tone(r) === "ready";
    if (show === "new") return tone(r) === "new";
    return tone(r) === show;
  });
  const pickAll = (on) => {
    const ids = new Set(shown.map((r) => r.id));
    setRows((old) => old.map((r) => (ids.has(r.id) ? { ...r, keep: on } : r)));
  };
  const kept = rows.filter((r) => r.keep && r.state !== "error");
  const finals = uniqueNames(kept.map((r) => safeName(nameOf(r) || r.path)));
  const finalOf = new Map(kept.map((r, i) => [r.id, finals[i]]));
  const bytes = kept.reduce((n, r) => n + [...r.images, r.video, r.pdf].filter(Boolean).reduce((s, f) => s + f.size, 0), 0);

  async function download() {
    setBusy("Making the ZIP…");
    setNote("");
    try {
      const parts = [];
      const done = new Promise((ok, fail) => {
        const z = new Zip((err, chunk, last) => {
          if (err) return fail(err);
          parts.push(chunk);
          if (last) ok();
        });
        (async () => {
          for (const r of kept) {
            for (const f of [...r.images, r.video, r.pdf].filter(Boolean)) {
              const e = new ZipPassThrough(finalOf.get(r.id) + "/" + f.name);
              z.add(e);
              e.push(new Uint8Array(await f.arrayBuffer()), true);
            }
          }
          z.end();
        })().catch(fail);
      });
      await done;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(parts, { type: "application/zip" }));
      a.download = "renamed-folders.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      setNote(kept.length + " folders are in renamed-folders.zip. Drop this ZIP into Products to list them.");
    } catch (e) {
      setNote("The ZIP could not be made: " + e.message);
    }
    setBusy("");
  }

  return (
    <section className="namerPage tw:grid! tw:content-start! tw:gap-3.5!" hidden={!visible}>
      <div
        className={"namerDrop" + (over ? " over" : "")}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); add(dropped(e.dataTransfer)); }}
      >
        <FolderUp size={28} />
        <div>
          <h3>Folders with no proper name? Drop them here</h3>
          <p>
            Gemini looks at two photos of each folder and suggests a name like <b>Oval Halo Moissanite Ring 3-4gm</b>.
            Check the names, then download one ZIP with the renamed folders and drop it into Products.
          </p>
          <p className="namerHint">
            Many folders at once: select them all in File Explorer or Finder and <b>drag them here</b>. "Choose folders" opens one folder per click (or one parent folder holding all of them), and every pick is added to the list.
          </p>
        </div>
        <div className="namerBtns tw:flex! tw:flex-wrap! tw:gap-2!">
          <button onClick={() => folder.current?.click()} title="Your browser lets you pick one folder at a time. Pick a parent folder to get every folder inside it.">Choose folders</button>
          <button onClick={() => pics.current?.click()}>Choose photos</button>
          <button onClick={() => zip.current?.click()}>Choose ZIP</button>
        </div>
        <input hidden type="file" ref={folder} webkitdirectory="" multiple onChange={(e) => { add([...e.target.files]); e.target.value = ""; }} />
        <input hidden type="file" ref={pics} accept="image/png,image/jpeg,image/webp,.jfif" multiple onChange={(e) => { addPhotos([...e.target.files]); e.target.value = ""; }} />
        <input hidden type="file" ref={zip} accept=".zip" multiple onChange={(e) => { add([...e.target.files]); e.target.value = ""; }} />
      </div>

      <div className="namerBar tw:flex! tw:flex-wrap! tw:items-center! tw:gap-2!">
        <label>Stone in these folders
          <select value={stone} onChange={(e) => setStone(e.target.value)}>
            {STONES.map((s) => <option key={s} value={s}>{s || "Do not add a stone"}</option>)}
          </select>
        </label>
        <label className="insCheck" title="Tick this when the photos you choose are all of one product"><input type="checkbox" checked={together} onChange={(e) => setTogether(e.target.checked)} /> Chosen photos are one product</label>
        <label className="insCheck"><input type="checkbox" checked={weight} onChange={(e) => setWeight(e.target.checked)} /> Add a weight guess (3-4gm)</label>
        <button className="primary" onClick={analyse} disabled={!!busy || !rows.length}><Wand2 size={15} /> {busy.startsWith("Reading") ? busy : "Name the folders"}</button>
        <button onClick={download} disabled={!!busy || !kept.length}><Download size={15} /> {busy === "Making the ZIP…" ? busy : "Download ZIP (" + kept.length + ")"}</button>
        <button onClick={() => setRows([])} disabled={!!busy || !rows.length}><Trash2 size={15} /> Clear</button>
      </div>
      <div className="namerBar namerFind">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search old or new name" aria-label="Search folders" />
        <select value={show} onChange={(e) => setShow(e.target.value)} aria-label="Show">
          <option value="all">All ({rows.length})</option>
          <option value="new">Not named yet ({rows.filter((r) => tone(r) === "new").length})</option>
          <option value="work">Working ({rows.filter((r) => tone(r) === "work").length})</option>
          <option value="ready">Named ({rows.filter((r) => tone(r) === "ready").length})</option>
          <option value="bad">Failed ({rows.filter((r) => tone(r) === "bad").length})</option>
          <option value="selected">Selected ({rows.filter((r) => r.keep).length})</option>
          <option value="unselected">Not selected ({rows.filter((r) => !r.keep).length})</option>
        </select>
        <button onClick={() => pickAll(true)} disabled={!shown.length}>Select all{shown.length !== rows.length ? " shown" : ""}</button>
        <button onClick={() => pickAll(false)} disabled={!shown.length}>Deselect all{shown.length !== rows.length ? " shown" : ""}</button>
        <small>{`${shown.length} of ${rows.length} shown`}</small>
      </div>
      <p className="insNote">
        The photos tell Gemini the kind of piece, the shape and the style only. The stone is the one you choose above, and the weight
        is a guess from your own price sheet, so check both. Pictures are not kept. Videos and PDFs go into the ZIP too; other files are left out.
        {bytes > 0 && " · " + kept.length + " folders · " + mb(bytes)}
      </p>
      {note && <p className="insNote" role="status">{note}</p>}

      {!!rows.length && (
        <div className="namerList">
          <div className="namerRow head"><span /><span>Now</span><span>New name</span><span>Photos</span></div>
          {shown.map((r) => (
            <div className={"namerRow" + (r.state === "error" ? " bad" : "")} data-tone={tone(r)} data-off={!r.keep} key={r.id}>
              <input type="checkbox" checked={r.keep} onChange={(e) => patch(r.id, { keep: e.target.checked })} aria-label={"Include " + r.path} />
              <span className="was">{r.path}</span>
              {r.state === "error" ? (
                <span className="msg">{r.msg || r.error}</span>
              ) : (
                <input
                  value={r.typed ? r.name : r.ai ? nameOf(r) : r.state === "work" ? "Reading photos…" : ""}
                  placeholder="Press Name the folders, or type a name"
                  disabled={r.state === "work"}
                  onChange={(e) => patch(r.id, { name: e.target.value, typed: true })}
                />
              )}
              <small>{r.images.length}{r.video ? " + video" : ""}{r.skipped.length ? " · skipped " + r.skipped.length : ""}</small>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
