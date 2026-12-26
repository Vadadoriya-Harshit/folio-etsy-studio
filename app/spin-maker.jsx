"use client";

import { useEffect, useRef, useState } from "react";
import { Rotate3D, ArrowLeft, ArrowRight, Pause, Play, Download, Plus, Trash2, ArrowLeftRight } from "lucide-react";
import s from "./spin.module.css";

import { renderer } from "../lib/spin-motion";

const limit = 72;

async function draw(canvas, file) {
  const bitmap = await createImageBitmap(file);
  try {
    const ctx = canvas.getContext("2d");
    const side = canvas.width;
    const scale = side / Math.max(bitmap.width, bitmap.height);
    const w = bitmap.width * scale, h = bitmap.height * scale;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, side, side);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, (side - w) / 2, (side - h) / 2, w, h);
  } finally {
    bitmap.close();
  }
}

async function encode(frames, seconds, mode, depth, signal, progress) {
  const { Output, BufferTarget, CanvasSource, Mp4OutputFormat, WebMOutputFormat, canEncodeVideo } = await import("mediabunny");
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1080;
  const size = { width: 1080, height: 1080 };
  const mp4 = await canEncodeVideo("avc", size);
  if (!mp4 && !(await canEncodeVideo("vp9", size))) throw Error("codec");
  const target = new BufferTarget();
  const output = new Output({ format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target });
  const source = new CanvasSource(canvas, { codec: mp4 ? "avc" : "vp9", bitrate: 6000000 });
  output.addVideoTrack(source, { frameRate: 30 });
  await output.start();
  try {
    const paint = renderer(canvas, frames, mode, depth, (canvas, frame) => draw(canvas, frame.file));
    const ticks = seconds * 30;
    for (let j = 0; j < ticks; j++) {
      signal.throwIfAborted();
      await paint(j / ticks);
      await source.add(j / 30, 1 / 30);
      if (j % 3 === 0) progress(Math.round((j + 1) * 100 / ticks));
    }
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  }
  const ext = mp4 ? "mp4" : "webm";
  return { blob: new Blob([target.buffer], { type: "video/" + ext }), ext };
}

export default function SpinMaker({ visible }) {
  const [frames, setFrames] = useState([]);
  const [index, select] = useState(0);
  const [playing, play] = useState(false);
  const [seconds, duration] = useState(6);
  const [busy, status] = useState("");
  const [error, warn] = useState("");
  const [result, save] = useState(null);
  const input = useRef(null), job = useRef(null), serial = useRef(0);
  const [choice, choose] = useState("auto");
  const [depth, setDepth] = useState(6);
  const stage = useRef(null), phase = useRef(0);
  const [paused, pause] = useState(false);
  function resetPlayer() {
    phase.current = 0;
    pause(false);
    play(false);
  }
  const count = frames.length;
  const mode = count === 1 ? "model" : choice === "auto" ? (count < 12 ? "sweep" : "original") : choice;

  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => { if (!visible) resetPlayer(); }, [visible]);
  useEffect(() => {
    if (result) return () => URL.revokeObjectURL(result.url);
  }, [result]);
  useEffect(() => {
    if (!visible || !playing || !count) return;
    let stopped = false, id, start;
    const paint = renderer(stage.current, frames, mode, depth, async (canvas, frame) => {
      const img = new Image();
      img.src = frame.src;
      await img.decode();
      canvas.getContext("2d").drawImage(img, 0, 0);
    });
    async function tick(now) {
      start ??= now - phase.current * seconds * 1000;
      try {
        const nextPhase = (now - start) / (seconds * 1000);
        const at = await paint(nextPhase);
        if (stopped) return;
        phase.current = nextPhase % 1;
        select(at);
        id = requestAnimationFrame(tick);
      } catch {
        if (!stopped) {
          play(false);
          warn("Try a clearer photo on a plain white background.");
        }
      }
    }
    id = requestAnimationFrame(tick);
    return () => { stopped = true; cancelAnimationFrame(id); };
  }, [visible, playing, count, seconds, frames, mode, depth]);

  function update(next, at = 0) {
    resetPlayer();
    save(null);
    if (!next.length) choose("auto");
    setFrames(next);
    select(at);
  }
  function move(to) {
    const next = frames.slice();
    next.splice(to, 0, ...next.splice(index, 1));
    update(next, to);
  }
  async function add(files) {
    if (!files.length || job.current) return;
    if (files.length + count > limit) return warn("Choose up to 72 photos in total.");
    const controller = job.current = new AbortController();
    resetPlayer();
    warn("");
    const accepted = [], rejected = [];
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 480;
    const sorted = Array.from(files).sort((a,b) => a.name.localeCompare(b.name, "en", { numeric: true }));
    try {
      for (const file of sorted) {
        if (controller.signal.aborted) return;
        status("Reading photo " + (accepted.length + rejected.length + 1) + " of " + sorted.length);
        try {
          if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 20 * 1024 ** 2) throw Error();
          await draw(canvas, file);
          accepted.push({ file, id: ++serial.current, src: canvas.toDataURL("image/jpeg", 0.88) });
        } catch {
          rejected.push(file.name);
        }
      }
      if (controller.signal.aborted) return;
      if (accepted.length) update([...frames, ...accepted]);
      if (rejected.length) warn("Skipped " + rejected.length + " unreadable or unsupported file(s) including " + rejected[0] + ". Use JPG, PNG or WebP up to 20 MB each.");
    } finally {
      job.current = null;
      status("");
    }
  }
  async function render() {
    if (!count || job.current) return;
    const controller = job.current = new AbortController();
    status("Starting encoder…");
    warn("");
    resetPlayer();
    try {
      const { blob, ext } = await encode(frames, seconds, mode, depth, controller.signal, n => status("Encoding " + n + "%"));
      if (!controller.signal.aborted) save({ url: URL.createObjectURL(blob), ext });
    } catch (e) {
      if (!controller.signal.aborted) warn(e.message === "matte" ? "No outline found. Use a darker product on white." : "Video export failed. Try a current desktop Chrome or Edge browser on HTTPS or localhost.");
    } finally {
      job.current = null;
      status("");
    }
  }

  if (!visible) return null;
  return <article className={s.maker} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); add(e.dataTransfer.files); }}>
    <input hidden ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e => { add(e.target.files); e.target.value = ""; }} />
    <div className={s.head}><h1>Product spin</h1><small>Local processing · No AI</small></div>
    <div className={s.grid}>
      <div className={s.panel}>
        {count ? <>
          {playing || paused ? <canvas ref={stage} className={s.stage} width={480} height={480} aria-label="Motion preview" />
            : <img className={s.stage} src={frames[index].src} alt={"Angle " + (index + 1)} />}
          <div className={s.bar}>
            <button disabled={!!busy} aria-label={playing ? "Pause" : "Play"} onClick={() => { pause(playing); play(!playing); }}>{playing ? <Pause/> : <Play/>}</button>
            <input type="range" aria-label="Preview angle" disabled={count===1} min={0} max={count-1} value={index} onChange={e => { resetPlayer(); select(+e.target.value); }} />
            <b>{index + 1} / {count}</b>
          </div>
        </> : <button className={s.drop} disabled={!!busy} onClick={() => input.current.click()}>
          <Rotate3D size={58}/><strong>Drop product photos here</strong>
          <span>or click to browse · JPG, PNG, WebP</span>
          <small>Up to 72 photos · 20 MB each</small>
        </button>}
      </div>
      <div className={s.panel}>
        <div className={s.head}><h2>Photo sequence</h2><button disabled={!!busy || count === limit} onClick={() => input.current.click()}><Plus/>Add photos</button></div>
        {!count && <p>Start with one photo on white for a simulated turn, or add several views in angle order. Files are sorted by name per upload.</p>}
        {count === 1 && <>
          <p>Simulated 360° · A shallow cutout rotates with a mirrored back. Use a plain white background. Check the edges before sharing.</p>
          <label className={s.head}>Simulated depth
            <input type="range" min="2" max="16" value={depth} disabled={!!busy} onChange={e => { if (paused) resetPlayer(); setDepth(+e.target.value); save(null); }} />
            {depth}%
          </label>
        </>}
        {count > 1 && <>
          <label className={s.head}>Motion
            <select value={choice} disabled={!!busy} onChange={e => { resetPlayer(); choose(e.target.value); save(null); }}>
              <option value="auto">Auto</option>
              <option value="sweep">Partial sweep</option>
              <option value="loop">Smooth 360° loop</option>
              <option value="original">Original frames</option>
            </select>
          </label>
          <small>{mode === "sweep" ? "Partial sweep · Blends views forward and back. Choose Smooth 360° loop if your photos cover the full circle."
            : mode === "loop" ? "Blends adjacent views, including last to first. Use evenly spaced views around the product. Unseen details cannot be recovered."
            : "Original frames · Plays each photo in order without blending. For missing angles, try Partial sweep."}</small>
        </>}
        {count > 0 && <>
          <div className={s.strip}>{frames.map((frame,i) => <button key={frame.id} title={frame.file.name} aria-label={"Select angle " + (i+1)} aria-pressed={index===i} onClick={() => { resetPlayer(); select(i); }}><img src={frame.src} alt=""/>{i+1}</button>)}</div>
          <div className={s.bar}>
            <button aria-label="Move earlier" disabled={!!busy || !index} onClick={() => move(index-1)}><ArrowLeft/></button>
            <button aria-label="Move later" disabled={!!busy || index===count-1} onClick={() => move(index+1)}><ArrowRight/></button>
            <button disabled={!!busy || count < 2} onClick={() => update([...frames].reverse())}><ArrowLeftRight/>Reverse</button>
            <button aria-label="Remove selected photo" disabled={!!busy} onClick={() => update(frames.filter((_,i) => i!==index), Math.max(0,index-1))}><Trash2/></button>
          </div>
        </>}
        <label className={s.head}>Duration<select value={seconds} disabled={!!busy} onChange={e => { duration(+e.target.value); save(null); }}>
          {[3,6,9,12,15].map(n => <option key={n} value={n}>{n} seconds</option>)}
        </select></label>
        <small>1080 × 1080 · Silent · MP4 where available, otherwise WebM</small>
        {error && <p role="alert">{error}</p>}
        {busy ? <div className={s.head}><span role="status">{busy}</span><button onClick={() => job.current?.abort()}>Cancel</button></div>
          : result ? <a className={s.download} href={result.url} download={(mode === "model" ? "simulated-turn." : "product-spin.") + result.ext}><Download/> Download {result.ext.toUpperCase()}</a>
          : <button className="primary" disabled={!count} onClick={render}>{!count ? "Add a photo" : "Create video"}</button>}
        {count > 0 && <button disabled={!!busy} onClick={() => { update([]); warn(""); }}>Clear photos</button>}
      </div>
    </div>
  </article>;
}
