"use client";

import { useEffect, useRef, useState } from "react";
import { Rotate3D, ArrowLeft, ArrowRight, Pause, Play, Download, Plus, Trash2, ArrowLeftRight } from "lucide-react";
import s from "./spin.module.css";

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

async function encode(frames, seconds, signal, progress) {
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
    // Place each real angle on a fixed timeline, independent of decoding speed.
    const ticks = seconds * 30;
    for (let i = 0; i < frames.length; i++) {
      signal.throwIfAborted();
      await draw(canvas, frames[i].file);
      const end = Math.round((i + 1) * ticks / frames.length);
      for (let j = Math.round(i * ticks / frames.length); j < end; j++) {
        signal.throwIfAborted();
        await source.add(j / 30, 1 / 30);
      }
      progress(i + 1);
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
  const count = frames.length;

  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => {
    if (result) return () => URL.revokeObjectURL(result.url);
  }, [result]);
  useEffect(() => {
    if (!visible || !playing || count < 2) return;
    const id = setInterval(() => select(i => (i + 1) % count), seconds * 1000 / count);
    return () => clearInterval(id);
  }, [visible, playing, count, seconds]);

  function update(next, at = 0) {
    play(false);
    save(null);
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
    play(false);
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
    if (count < 2 || job.current) return;
    const controller = job.current = new AbortController();
    status("Starting encoder…");
    warn("");
    play(false);
    try {
      const { blob, ext } = await encode(frames, seconds, controller.signal, n => status("Encoding " + n + " of " + count));
      if (!controller.signal.aborted) save({ url: URL.createObjectURL(blob), ext });
    } catch {
      if (!controller.signal.aborted) warn("Video export failed. Try a current desktop Chrome or Edge browser on HTTPS or localhost.");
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
          <img className={s.stage} src={frames[index].src} alt={"Angle " + (index + 1)} />
          <div className={s.bar}>
            <button disabled={count < 2 || !!busy} aria-label={playing ? "Pause" : "Play"} onClick={() => play(!playing)}>{playing ? <Pause/> : <Play/>}</button>
            <input type="range" aria-label="Preview angle" min={0} max={count-1} value={index} onChange={e => { play(false); select(+e.target.value); }} />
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
        <p>Keep the camera still and rotate the product in equal steps. Use 24–36 angles for a full turn. Only the views you supply will appear.</p>
        <small>Each upload is sorted by filename, then added to the end.</small>
        {count > 0 && <>
          <div className={s.strip}>{frames.map((frame,i) => <button key={frame.id} title={frame.file.name} aria-label={"Select angle " + (i+1)} aria-pressed={index===i} onClick={() => { play(false); select(i); }}><img src={frame.src} alt=""/>{i+1}</button>)}</div>
          <div className={s.bar}>
            <button aria-label="Move earlier" disabled={!!busy || !index} onClick={() => move(index-1)}><ArrowLeft/></button>
            <button aria-label="Move later" disabled={!!busy || index===count-1} onClick={() => move(index+1)}><ArrowRight/></button>
            <button disabled={!!busy || count < 2} onClick={() => update([...frames].reverse())}><ArrowLeftRight/>Reverse</button>
            <button aria-label="Remove selected photo" disabled={!!busy} onClick={() => update(frames.filter((_,i) => i!==index), Math.max(0,index-1))}><Trash2/></button>
          </div>
        </>}
        <label className={s.head}>One rotation<select value={seconds} disabled={!!busy} onChange={e => { duration(+e.target.value); save(null); }}>
          {[3,6,9,12,15].map(n => <option key={n} value={n}>{n} seconds</option>)}
        </select></label>
        <small>1080 × 1080 · Silent · MP4 where available, otherwise WebM</small>
        {error && <p role="alert">{error}</p>}
        {busy ? <div className={s.head}><span role="status">{busy}</span><button onClick={() => job.current?.abort()}>Cancel</button></div>
          : result ? <a className={s.download} href={result.url} download={"product-spin." + result.ext}><Download/> Download {result.ext.toUpperCase()}</a>
          : <button className="primary" disabled={count < 2} onClick={render}>{count < 2 ? "Add at least 2 photos" : "Create video"}</button>}
        {count > 0 && <button disabled={!!busy} onClick={() => { update([]); warn(""); }}>Clear photos</button>}
      </div>
    </div>
  </article>;
}
