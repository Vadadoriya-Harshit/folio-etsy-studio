"use client";

import { useEffect, useRef, useState } from "react";
import {
  Rotate3D, ArrowLeft, ArrowRight, Pause, Play, Download, Plus, Trash2,
  ArrowLeftRight, RotateCcw, Volume2, VolumeX, Music, Sparkles, SlidersHorizontal,
  Box, Palette, Wand2, Upload, X
} from "lucide-react";
import s from "./spin.module.css";

import { createPainter } from "../lib/catalog-render";
import { smartOutline, profiles, suggest } from "../lib/jewellery-profile";
import { inspectRing, ringFit } from "../lib/ring-fit";
import { analyzePalette, backdrops, fit, resolveStyle } from "../lib/catalog-media";
import { motionPresets } from "../lib/orbit";
import { buildAudioBuffer, buildCustomAudioBuffer, musicMap, musicTracks } from "../lib/spin-audio";

const limit = 72;
const aspects = [
  { id: "1:1", label: "1:1 Etsy", width: 1080, height: 1080, previewW: 480, previewH: 480 },
  { id: "4:5", label: "4:5 Post", width: 1080, height: 1350, previewW: 432, previewH: 540 },
  { id: "9:16", label: "9:16 Reel", width: 1080, height: 1920, previewW: 324, previewH: 576 }
];

const lookRecipes = [
  { id: "pearl", label: "Studio Pearl", patch: { style: "pearl", sparkle: 0, pedestal: false, vignette: false, preset: "classic", cinematic: true, travel: 70, music: "luxury" } },
  { id: "auto", label: "Auto Luxury", patch: { style: "auto", sparkle: 25, pedestal: false, vignette: true, preset: "hero", cinematic: true, travel: 72, music: "luxury" } },
  { id: "etsy", label: "Bright Etsy", patch: { style: "white", sparkle: 0, pedestal: false, vignette: false, preset: "classic", cinematic: false, travel: 40, music: "none" } },
  { id: "gold", label: "Dark Gold", patch: { style: "obsidian", sparkle: 45, pedestal: true, vignette: true, preset: "hero", cinematic: true, travel: 78, music: "luxury" } },
  { id: "blush", label: "Rose Blush", patch: { style: "blush", sparkle: 25, pedestal: false, vignette: true, preset: "float", cinematic: true, travel: 60, music: "royal" } }
];

const defaults = {
  category: "pendant",
  face: 0,
  rear: 0,
  backMode: "mirror",
  thickness: 12,
  relief: 65,
  bend: 45,
  tolerance: 24,
  edgeColor: "#ffce93",
  headSize: 100,
  bandSize: 100,
  style: "pearl",
  cinematic: true,
  preset: "classic",
  travel: 70,
  focus: 20,
  white: 239,
  zoom: 100,
  x: 0,
  y: 0,
  clean: false,
  start: 0,
  end: 100,
  elevation: 12,
  sparkle: 0,
  pedestal: false,
  vignette: false,
  aspect: "1:1",
  music: "luxury",
  volume: 65,
  musicFade: true,
  palette: null
};

async function encode(frames, seconds, mode, settings, customAudio, signal, progress) {
  const {
    Output, BufferTarget, CanvasSource, AudioBufferSource,
    Mp4OutputFormat, WebMOutputFormat, canEncodeVideo, getFirstEncodableAudioCodec
  } = await import("mediabunny");
  const spec = aspects.find(a => a.id === settings.aspect) || aspects[0];
  const canvas = document.createElement("canvas");
  canvas.width = spec.width;
  canvas.height = spec.height;
  const size = { width: spec.width, height: spec.height };
  const mp4 = await canEncodeVideo("avc", size);
  if (!mp4 && !(await canEncodeVideo("vp9", size))) throw Error("codec");
  const format = mp4 ? new Mp4OutputFormat() : new WebMOutputFormat();
  const target = new BufferTarget();
  const output = new Output({ format, target });
  const source = new CanvasSource(canvas, { codec: mp4 ? "avc" : "vp9", bitrate: 6000000 });
  output.addVideoTrack(source, { frameRate: 30 });

  // Build & attach studio soundtrack (procedural or custom uploaded audio).
  const wantAudio = (settings.music && settings.music !== "none") && settings.volume > 0;
  let audioBuffer = null, audioSource = null, audioSkipped = false;
  if (wantAudio) {
    try {
      const vol = settings.volume / 100;
      audioBuffer = settings.music === "custom" && customAudio
        ? await buildCustomAudioBuffer(customAudio.file, seconds, vol, settings.musicFade)
        : buildAudioBuffer(settings.music, seconds, vol, settings.musicFade);
      const supported = typeof format.getSupportedAudioCodecs === "function"
        ? format.getSupportedAudioCodecs()
        : (mp4 ? ["aac", "opus"] : ["opus", "vorbis"]);
      const audioCodec = await getFirstEncodableAudioCodec(supported, {
        numberOfChannels: audioBuffer.numberOfChannels,
        sampleRate: audioBuffer.sampleRate,
        bitrate: 128000
      });
      if (audioCodec) {
        audioSource = new AudioBufferSource({ codec: audioCodec, bitrate: 128000 });
        output.addAudioTrack(audioSource);
      } else {
        audioSkipped = true;
      }
    } catch {
      audioSkipped = true;
      audioBuffer = null;
      audioSource = null;
    }
  }

  await output.start();
  const painter = createPainter(canvas, frames, mode, settings);
  try {
    if (audioSource && audioBuffer) {
      signal.throwIfAborted();
      await audioSource.add(audioBuffer);
      audioSource.close();
    }
    const ticks = seconds * 30;
    for (let j = 0; j < ticks; j++) {
      signal.throwIfAborted();
      await painter.paint(j / ticks);
      await source.add(j / 30, 1 / 30);
      if (j % 3 === 0 || j === ticks - 1) progress(Math.round((j + 1) * 100 / ticks));
    }
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  } finally { painter.dispose(); }
  const ext = mp4 ? "mp4" : "webm";
  return { blob: new Blob([target.buffer], { type: "video/" + ext }), ext, hasAudio: Boolean(audioSource), audioSkipped };
}

export default function SpinMaker({ visible }) {
  const [frames, setFrames] = useState([]);
  const [index, select] = useState(0);
  const [playing, play] = useState(false);
  const [seconds, duration] = useState(6);
  const [busy, status] = useState("");
  const [encodePct, setEncodePct] = useState(0);
  const [error, warn] = useState("");
  const [result, save] = useState(null);
  const [tab, setTab] = useState("look");
  const [choice, choose] = useState("original");
  const [settings, configure] = useState(defaults);
  const [cursor, setCursor] = useState(0);
  const [ready, setReady] = useState(false);
  const [building, buildingState] = useState(false);
  const [muted, setMuted] = useState(false);
  const [customAudio, setCustomAudio] = useState(null);
  const [previewTrack, setPreviewTrack] = useState("");

  const input = useRef(null), audioInput = useRef(null), job = useRef(null), serial = useRef(0);
  const stage = useRef(null), phase = useRef(0), painter = useRef(null);
  const audioCtxRef = useRef(null), audioNodeRef = useRef(null);
  const previewCtxRef = useRef(null), previewNodeRef = useRef(null);

  const count = frames.length;
  const special = frames[0]?.kind;
  const mode = special || (count === 1 && choice !== "jewellery" ? "detail" : choice);
  const match = ringFit(frames);
  const spatial = mode === "jewellery" || mode === "cluster" || mode === "model" || mode === "hull";
  const aspectSpec = aspects.find(a => a.id === settings.aspect) || aspects[0];
  const resolvedStyle = resolveStyle(settings.style, settings.palette);
  const activeStyleMeta = backdrops.find(b => b.id === resolvedStyle) || backdrops[2];
  const activeMusicLabel = settings.music === "custom" && customAudio
    ? customAudio.name.replace(/\.[^.]+$/, "").slice(0, 18)
    : (musicMap[settings.music]?.label || "Silent");

  function stopAudio() {
    if (audioNodeRef.current) {
      try { audioNodeRef.current.stop(); } catch {}
      try { audioNodeRef.current.disconnect(); } catch {}
      audioNodeRef.current = null;
    }
  }
  function stopTrackPreview() {
    if (previewNodeRef.current) {
      try { previewNodeRef.current.stop(); } catch {}
      try { previewNodeRef.current.disconnect(); } catch {}
      previewNodeRef.current = null;
    }
    setPreviewTrack("");
  }

  function resetPlayer() {
    stopAudio();
    phase.current = 0;
    setCursor(0);
    play(false);
  }
  function adjust(patch) {
    setReady(false);
    save(null);
    warn("");
    configure(prev => ({ ...prev, ...patch }));
  }
  function adjustAudio(patch) {
    save(null);
    warn("");
    configure(prev => ({ ...prev, ...patch }));
  }
  const { music: _m, volume: _v, musicFade: _f, ...visualSettings } = settings;
  const visualKey = JSON.stringify(visualSettings);
  function applyRecipe(recipe) {
    stopTrackPreview();
    const patch = { ...recipe.patch };
    if (recipe.id === "auto" && settings.palette) {
      patch.music = settings.palette.suggestedMusic || "luxury";
      patch.edgeColor = settings.palette.edgeColor || "#e8ce96";
    }
    adjust(patch);
  }
  function resetSettings() {
    stopAudio();
    stopTrackPreview();
    play(false);
    save(null);
    warn("");
    setCustomAudio(null);
    const keepPalette = settings.palette;
    const base = {
      ...defaults,
      palette: keepPalette,
      edgeColor: keepPalette?.edgeColor || defaults.edgeColor,
      music: keepPalette?.suggestedMusic || defaults.music
    };
    if (count && choice === "jewellery") {
      const sug = suggest(frames);
      if (sug) Object.assign(base, sug);
    }
    configure(base);
    duration(6);
    phase.current = 0;
    setCursor(0);
  }
  function changeMode(value) {
    resetPlayer();
    select(0);
    choose(value);
    setReady(false);
    warn("");
    save(null);
    if (value === "jewellery" && count && !frames.some(f => f.id === settings.face)) {
      configure(prev => ({ ...prev, ...(suggest(frames) || { face: frames[0].id, rear: 0 }) }));
    }
  }

  useEffect(() => () => {
    job.current?.abort();
    stopAudio();
    stopTrackPreview();
    audioCtxRef.current?.close?.().catch(() => {});
    previewCtxRef.current?.close?.().catch(() => {});
  }, []);
  useEffect(() => {
    if (!visible) {
      resetPlayer();
      stopTrackPreview();
    }
  }, [visible]);
  useEffect(() => {
    if (result) return () => URL.revokeObjectURL(result.url);
  }, [result]);

  // Paint preview canvas whenever frames, mode, aspect or settings change.
  useEffect(() => {
    if (!visible || !count || !stage.current) return;
    setReady(false);
    buildingState(true);
    const view = createPainter(stage.current, frames, mode, settings);
    painter.current = view;
    stage.current.getContext("2d").clearRect(0, 0, aspectSpec.previewW, aspectSpec.previewH);
    view.paint(phase.current).then(() => {
      if (painter.current === view) setReady(true);
    }).catch(e => {
      if (painter.current === view) warn(
        mode === "jewellery"
          ? "Could not isolate the jewellery. Try a plain contrasting background or transparent PNG, check both selected photos and adjust background tolerance. WebGL 2 is required."
          : mode === "hull"
            ? (e.message === "background"
              ? "Use a white or transparent background, with space around the product. Try adjusting the white threshold."
              : e.message === "alignment"
                ? "The silhouettes do not line up. Check angle order, camera height and the centre of rotation."
                : "3D preview failed. Check WebGL 2 support and your photo set.")
            : mode === "model"
              ? "Cannot display this model. Use a self-contained GLB 2.0 with embedded textures and enable WebGL 2."
              : "Cannot open the media. Use a supported photo or a short H.264 MP4."
      );
    }).finally(() => { if (painter.current === view) buildingState(false); });
    return () => { painter.current = null; view.dispose(); };
  }, [visible, count, frames, mode, visualKey, aspectSpec.previewW, aspectSpec.previewH]);

  function seek(t) {
    stopAudio();
    play(false);
    phase.current = t;
    setCursor(Math.round(t * 1000));
    const view = painter.current;
    view?.paint(t).then(i => { if (view === painter.current && i != null) select(i); }).catch(() => warn("Cannot display this frame."));
  }

  // Synced video + procedural/custom audio playback loop.
  useEffect(() => {
    if (!playing || !ready || !visible) {
      stopAudio();
      return;
    }
    stopTrackPreview();
    const view = painter.current;
    let id, stopped = false, start;

    async function startMusic() {
      if (muted || settings.music === "none" || settings.volume <= 0) return;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = audioCtxRef.current && audioCtxRef.current.state !== "closed"
          ? audioCtxRef.current
          : (audioCtxRef.current = new Ctx());
        if (ctx.state === "suspended") await ctx.resume();
        const buf = settings.music === "custom" && customAudio
          ? await buildCustomAudioBuffer(customAudio.file, seconds, settings.volume / 100, settings.musicFade)
          : buildAudioBuffer(settings.music, seconds, settings.volume / 100, settings.musicFade);
        if (stopped) return;
        const node = ctx.createBufferSource();
        node.buffer = buf;
        node.loop = true;
        node.connect(ctx.destination);
        node.start(0, (phase.current * seconds) % buf.duration);
        audioNodeRef.current = node;
      } catch {
        // Never block visual playback if audio context is unavailable.
      }
    }
    startMusic();

    async function tick(now) {
      start ??= now - phase.current * seconds * 1000;
      try {
        const t = ((now - start) / (seconds * 1000)) % 1;
        const at = await view.paint(t);
        if (stopped) return;
        phase.current = t;
        setCursor(Math.floor(t * 1000));
        if (at != null && mode !== "jewellery") select(at);
        id = requestAnimationFrame(tick);
      } catch {
        if (!stopped) { play(false); warn("Unable to play this frame."); }
      }
    }
    id = requestAnimationFrame(tick);
    return () => { stopped = true; cancelAnimationFrame(id); stopAudio(); };
  }, [visible, playing, ready, seconds, muted, settings.music, settings.volume, settings.musicFade, customAudio]);

  async function toggleTrackPreview(trackId) {
    if (previewTrack === trackId) {
      stopTrackPreview();
      return;
    }
    stopAudio();
    play(false);
    stopTrackPreview();
    if (trackId === "none") return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return warn("Audio preview requires Web Audio support.");
      const ctx = previewCtxRef.current && previewCtxRef.current.state !== "closed"
        ? previewCtxRef.current
        : (previewCtxRef.current = new Ctx());
      if (ctx.state === "suspended") await ctx.resume();
      const buf = trackId === "custom" && customAudio
        ? await buildCustomAudioBuffer(customAudio.file, Math.max(4, Math.min(seconds, 10)), settings.volume / 100, true)
        : buildAudioBuffer(trackId, 6, Math.max(0.15, settings.volume / 100), true);
      const node = ctx.createBufferSource();
      node.buffer = buf;
      node.loop = true;
      node.connect(ctx.destination);
      node.start();
      previewNodeRef.current = node;
      setPreviewTrack(trackId);
    } catch {
      warn("Could not play this audio preview.");
    }
  }

  function handleCustomAudio(file) {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) return warn("Choose an audio file up to 25 MB (MP3, WAV, M4A, OGG).");
    stopTrackPreview();
    setCustomAudio({ file, name: file.name });
    adjustAudio({ music: "custom" });
  }

  function update(next, at = 0) {
    resetPlayer();
    save(null);
    setReady(false);
    if (next.length && choice === "jewellery") {
      const face = next.some(f => f.id === settings.face) ? settings.face : next[0].id;
      const rear = next.some(f => f.id === settings.rear && f.id !== face) ? settings.rear : 0;
      if (face !== settings.face || rear !== settings.rear) configure(prev => ({ ...prev, face, rear }));
    }
    if (next.length < 8 && choice === "hull") choose("original");
    if (!next.length) {
      choose("original");
      stopTrackPreview();
      setCustomAudio(null);
      configure(defaults);
    }
    if (next.length > 1 && choice !== "jewellery") {
      phase.current = choice === "sweep" ? Math.acos(1 - 2 * at / (next.length - 1)) / (2 * Math.PI) : at / next.length;
      setCursor(Math.round(phase.current * 1000));
    }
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
    const media = Array.from(files).filter(f => /\.(glb|mp4|mov|webm)$/i.test(f.name));
    if (special || (media.length && (count || files.length !== 1))) {
      return warn("Use one video, one GLB or a sequence of photos. Clear the current source to switch.");
    }
    if (media.length) {
      const file = media[0], kind = /\.glb$/i.test(file.name) ? "model" : "clip";
      if (file.size > (kind === "clip" ? 250 : 40) * 1024 * 1024) return warn("Use a video up to 250 MB or a GLB up to 40 MB.");
      warn("");
      update([{ file, kind }]);
      return;
    }
    if (files.length + count > limit) return warn("Choose up to 72 photos in total.");
    const controller = job.current = new AbortController();
    resetPlayer();
    warn("");
    const accepted = [], rejected = [];
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 112;
    const sorted = Array.from(files).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
    try {
      for (const file of sorted) {
        if (controller.signal.aborted) return;
        status("Reading photo " + (accepted.length + rejected.length + 1) + " of " + sorted.length);
        try {
          if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 20 * 1024 ** 2) throw Error();
          const bitmap = await createImageBitmap(file);
          let measurement, shape, palette;
          try {
            const probe = document.createElement("canvas");
            probe.width = 320;
            probe.height = Math.min(640, Math.max(1, Math.round(320 * bitmap.height / bitmap.width)));
            const ctx = probe.getContext("2d");
            ctx.drawImage(bitmap, 0, 0, 320, probe.height);
            const data = ctx.getImageData(0, 0, 320, probe.height).data;
            measurement = inspectRing(data, 320, probe.height);
            palette = analyzePalette(data, 320, probe.height);
            try {
              const { category, width, height, coverage } = smartOutline(data, 320, probe.height, defaults.tolerance);
              shape = { category, width, height, coverage };
            } catch { /* On-hand or lifestyle photos can still be used in other modes. */ }
            fit(canvas.getContext("2d"), bitmap);
          } finally { bitmap.close(); }
          accepted.push({ measurement, outline: shape, palette, file, id: ++serial.current, src: canvas.toDataURL("image/png") });
        } catch {
          rejected.push(file.name);
        }
      }
      if (controller.signal.aborted) return;
      if (accepted.length) {
        const combined = [...frames, ...accepted];
        const bestPalette = settings.palette || accepted.find(f => f.palette)?.palette || null;
        const autoPatch = bestPalette && !count
          ? { palette: bestPalette, edgeColor: bestPalette.edgeColor, music: bestPalette.suggestedMusic || "luxury" }
          : bestPalette ? { palette: bestPalette } : {};
        if (combined.length < 8 && ringFit(combined)) {
          choose("cluster");
          if (Object.keys(autoPatch).length) configure(prev => ({ ...prev, ...autoPatch }));
        } else if (combined.length < 8 && (!count || choice === "jewellery")) {
          const res = suggest(combined);
          if (res) {
            choose("jewellery");
            configure(prev => ({
              ...prev,
              ...autoPatch,
              ...res,
              ...(count ? { category: prev.category, thickness: prev.thickness, face: prev.face, rear: prev.rear || res.rear } : {})
            }));
          } else if (Object.keys(autoPatch).length) {
            configure(prev => ({ ...prev, ...autoPatch }));
          }
        } else if (Object.keys(autoPatch).length) {
          configure(prev => ({ ...prev, ...autoPatch }));
        }
        if (count < 8 && accepted.length + count >= 8 && !rejected.length) choose("hull");
        update(combined);
      }
      if (rejected.length) warn("Skipped " + rejected.length + " unreadable or unsupported file(s) including " + rejected[0] + ". Use JPG, PNG or WebP up to 20 MB each.");
    } finally {
      job.current = null;
      status("");
    }
  }
  async function render() {
    if (!count || job.current) return;
    stopTrackPreview();
    const controller = job.current = new AbortController();
    setEncodePct(0);
    status("Preparing studio encoder…");
    warn("");
    resetPlayer();
    try {
      const { blob, ext, hasAudio, audioSkipped } = await encode(
        frames, seconds, mode, settings, customAudio, controller.signal,
        n => { setEncodePct(n); status("Rendering " + n + "%"); }
      );
      if (!controller.signal.aborted) {
        save({ url: URL.createObjectURL(blob), ext, hasAudio });
        if (audioSkipped) warn("Video created without audio — this browser does not support encoding audio into " + ext.toUpperCase() + ".");
      }
    } catch {
      if (!controller.signal.aborted) warn("Video export failed. Try a current desktop Chrome or Edge browser on HTTPS or localhost.");
    } finally {
      job.current = null;
      setEncodePct(0);
      status("");
    }
  }

  if (!visible) return null;
  return (
    <article
      className={s.maker}
      onDragOver={e => e.preventDefault()}
      onDrop={e => { e.preventDefault(); add(e.dataTransfer.files); }}
    >
      <input
        hidden ref={input} type="file" multiple
        accept="image/jpeg,image/png,image/webp,.mp4,.mov,.webm,.glb"
        onChange={e => { add(e.target.files); e.target.value = ""; }}
      />
      <input
        hidden ref={audioInput} type="file"
        accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/webm,.mp3,.wav,.m4a,.ogg"
        onChange={e => { handleCustomAudio(e.target.files?.[0]); e.target.value = ""; }}
      />

      {/* Sticky Top Action Bar — Reset, Add, Clear & Export all right up top */}
      <header className={s.topbar}>
        <div className={s.brand}>
          <div className={s.brandIcon}><Rotate3D size={20} /></div>
          <div className={s.brandText}>
            <h1>3D 360° Studio</h1>
            <div className={s.chips}>
              <span className={s.chip}>
                {mode === "jewellery" ? "Jewellery 3D" : mode === "cluster" ? "Cluster 3D" : mode === "hull" ? "Full-Turn 3D" : mode === "model" ? "GLB Model" : mode === "clip" ? "Turntable Clip" : count ? "Photo Studio" : "Local · HD"}
              </span>
              {settings.palette && <span className={s.chipAccent}>{settings.palette.label}</span>}
              <span className={s.chip}><Music size={12} /> {activeMusicLabel}</span>
            </div>
          </div>
        </div>

        <div className={s.topActions}>
          {!special && (
            <button disabled={!!busy || count === limit} onClick={() => input.current.click()}>
              <Plus /> {count ? "Add" : "Upload"}
            </button>
          )}
          <button disabled={!!busy} title="Reset look, motion, music and framing settings" onClick={resetSettings}>
            <RotateCcw /> Reset
          </button>
          {count > 0 && (
            <button disabled={!!busy} title="Remove all uploaded media" onClick={() => { update([]); warn(""); }}>
              <Trash2 /> Clear
            </button>
          )}
          {busy ? (
            <button className={s.dangerBtn} onClick={() => job.current?.abort()}>
              <X /> Cancel
            </button>
          ) : result ? (
            <a
              className={s.download}
              href={result.url}
              download={(mode === "detail" ? "product-detail." : "product-360.") + result.ext}
            >
              <Download /> Download {result.ext.toUpperCase()}
            </a>
          ) : (
            <button className="primary" disabled={!count || !ready} onClick={render}>
              <Sparkles /> Create video
            </button>
          )}
        </div>
      </header>

      {error && <div className={s.alert} role="alert">{error}</div>}
      {busy && (
        <div className={s.progressWrap} role="status">
          <div className={s.progressInfo}><span>{busy}</span><b>{encodePct ? encodePct + "%" : ""}</b></div>
          <div className={s.progressBar}><span style={{ width: (encodePct || 12) + "%" }} /></div>
        </div>
      )}

      {/* Main Two-Column Studio Workspace */}
      <div className={s.grid}>
        {/* Left: Preview Stage + Quick Looks + Filmstrip */}
        <section className={s.stagePanel}>
          {count ? (
            <>
              <div className={s.stageFrame}>
                <canvas
                  ref={stage}
                  className={s.stage}
                  width={aspectSpec.previewW}
                  height={aspectSpec.previewH}
                  aria-label="Product preview"
                  style={{ aspectRatio: `${aspectSpec.previewW} / ${aspectSpec.previewH}` }}
                />
                <div className={s.stageBadges}>
                  <span>{aspectSpec.width}×{aspectSpec.height}</span>
                  <span>{activeStyleMeta.label}</span>
                  {ready ? <span className={s.badgeOk}>Ready</span> : building ? <span>{mode === "hull" ? "Building 3D…" : "Loading…"}</span> : null}
                </div>
              </div>

              <div className={s.transport}>
                <button
                  className={s.playBtn}
                  disabled={!!busy || !ready}
                  aria-label={playing ? "Pause" : "Play"}
                  onClick={() => play(!playing)}
                >
                  {playing ? <Pause /> : <Play />}
                </button>
                <input
                  type="range"
                  aria-label="Preview position"
                  disabled={!ready || !!busy}
                  min="0"
                  max="999"
                  value={Math.min(999, cursor)}
                  onChange={e => seek(+e.target.value / 1000)}
                />
                <button
                  className={s.iconBtn}
                  aria-label={muted ? "Unmute music" : "Mute music"}
                  title={muted ? "Unmute preview music" : "Mute preview music"}
                  onClick={() => setMuted(!muted)}
                >
                  {muted || settings.music === "none" ? <VolumeX /> : <Volume2 />}
                </button>
                <b className={s.readout}>
                  {spatial ? Math.floor(cursor / 10) + "%" : count > 1 ? (index + 1) + "/" + count : (cursor * seconds / 1000).toFixed(1) + "s"}
                </b>
              </div>
            </>
          ) : (
            <button className={s.drop} disabled={!!busy} onClick={() => input.current.click()}>
              <div className={s.dropGlow}><Rotate3D size={52} /></div>
              <strong>Drop your product photo, video or GLB</strong>
              <span>Auto-matches studio backdrop, 3D lighting, sparkles & music</span>
              <div className={s.dropPills}>
                <span>JPG · PNG · WebP</span>
                <span>MP4 · MOV · WebM</span>
                <span>GLB 3D</span>
              </div>
            </button>
          )}

          {/* One-Click Studio Look Recipes */}
          <div className={s.recipeRow}>
            <span className={s.recipeLabel}><Wand2 size={14} /> Quick looks</span>
            <div className={s.recipeList}>
              {lookRecipes.map(r => {
                const active = settings.style === r.patch.style && settings.preset === r.patch.preset;
                return (
                  <button
                    key={r.id}
                    className={s.recipeBtn}
                    aria-pressed={active}
                    disabled={!!busy}
                    onClick={() => applyRecipe(r)}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Multi-photo Filmstrip */}
          {count > 1 && (
            <div className={s.filmstripWrap}>
              <div className={s.strip}>
                {frames.map((frame, i) => (
                  <button
                    key={frame.id}
                    title={frame.file.name}
                    aria-label={"Select angle " + (i + 1)}
                    aria-pressed={index === i}
                    onClick={() => {
                      if (mode === "jewellery") { select(i); return; }
                      seek(mode === "sweep" ? Math.acos(1 - 2 * i / (count - 1)) / (2 * Math.PI) : i / count);
                    }}
                  >
                    <img src={frame.src} alt="" />
                    <span>{i + 1}</span>
                  </button>
                ))}
              </div>
              <div className={s.stripTools}>
                <button aria-label="Move earlier" disabled={!!busy || !index} onClick={() => move(index - 1)}><ArrowLeft /></button>
                <button aria-label="Move later" disabled={!!busy || index === count - 1} onClick={() => move(index + 1)}><ArrowRight /></button>
                <button disabled={!!busy || count < 2} onClick={() => update([...frames].reverse())}><ArrowLeftRight /> Reverse</button>
                <button aria-label="Remove selected photo" disabled={!!busy} onClick={() => update(frames.filter((_, i) => i !== index), Math.max(0, index - 1))}><Trash2 /></button>
              </div>
            </div>
          )}
        </section>

        {/* Right: Clean Tabbed Inspector Panel */}
        <aside className={s.inspector}>
          <nav className={s.tabs} role="tablist" aria-label="Studio controls">
            {[
              { id: "look", label: "Look", icon: Palette },
              { id: "motion", label: "Motion", icon: SlidersHorizontal },
              { id: "fit", label: "3D & Fit", icon: Box },
              { id: "music", label: "Music", icon: Music }
            ].map(item => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  role="tab"
                  aria-selected={tab === item.id}
                  className={s.tabBtn}
                  onClick={() => setTab(item.id)}
                >
                  <Icon size={15} /> {item.label}
                </button>
              );
            })}
          </nav>

          <div className={s.tabBody}>
            {tab === "look" && (
              <>
                <div className={s.group}>
                  <div className={s.groupHead}>
                    <h3>Studio background</h3>
                    <small>{settings.style === "auto" ? "Auto: " + activeStyleMeta.label : activeStyleMeta.label}</small>
                  </div>
                  <div className={s.swatches}>
                    {backdrops.map(b => (
                      <button
                        key={b.id}
                        className={s.swatchBtn}
                        aria-pressed={settings.style === b.id}
                        disabled={!!busy}
                        onClick={() => adjust({ style: b.id })}
                        title={b.label}
                      >
                        <span className={s.swatchDot} style={{ background: b.swatch }} />
                        <b>{b.id === "auto" ? "Auto" : b.label.split(" ")[1] || b.label}</b>
                      </button>
                    ))}
                  </div>
                </div>

                <div className={s.group}>
                  <div className={s.groupHead}><h3>Lighting & effects</h3></div>
                  <label className={s.sliderRow}>
                    <span>Sparkle & glint</span>
                    <input type="range" min="0" max="100" disabled={!!busy} value={settings.sparkle} onChange={e => adjust({ sparkle: +e.target.value })} />
                    <b>{settings.sparkle}%</b>
                  </label>
                  <label className={s.toggleRow}>
                    <span>Studio pedestal ring</span>
                    <input type="checkbox" checked={settings.pedestal} disabled={!!busy} onChange={e => adjust({ pedestal: e.target.checked })} />
                  </label>
                  <label className={s.toggleRow}>
                    <span>Soft spotlight vignette</span>
                    <input type="checkbox" checked={settings.vignette} disabled={!!busy} onChange={e => adjust({ vignette: e.target.checked })} />
                  </label>
                </div>

                <div className={s.group}>
                  <div className={s.groupHead}><h3>Format & duration</h3></div>
                  <div className={s.pillGrid}>
                    {aspects.map(a => (
                      <button
                        key={a.id}
                        aria-pressed={settings.aspect === a.id}
                        disabled={!!busy}
                        onClick={() => adjust({ aspect: a.id })}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                  <div className={s.pillRow}>
                    {[3, 6, 9, 12, 15].map(n => (
                      <button
                        key={n}
                        aria-pressed={seconds === n}
                        disabled={!!busy}
                        onClick={() => { duration(n); save(null); }}
                      >
                        {n}s
                      </button>
                    ))}
                  </div>
                  <small className={s.hint}>
                    {aspectSpec.width} × {aspectSpec.height} · 30 fps · {settings.music === "none" ? "Silent" : "With audio"} · MP4 (or WebM)
                  </small>
                </div>
              </>
            )}

            {tab === "motion" && (
              <>
                {!special && count > 0 && (
                  <div className={s.group}>
                    <div className={s.groupHead}><h3>Spin mode</h3></div>
                    <select value={count === 1 && mode === "detail" ? "original" : choice} disabled={!!busy} onChange={e => changeMode(e.target.value)}>
                      <option value="cluster">Cluster ring · 3D</option>
                      <option value="jewellery">Jewellery · estimated 3D</option>
                      {count >= 8 && <option value="hull">3D from a full turn</option>}
                      <option value="original">{count === 1 ? "Photo close-up" : "Original views"}</option>
                      {count > 1 && <option value="sweep">Forward and back</option>}
                    </select>
                  </div>
                )}

                <div className={s.group}>
                  <div className={s.groupHead}><h3>Camera preset</h3></div>
                  <div className={s.presetList}>
                    {motionPresets.map(p => (
                      <button
                        key={p.id}
                        className={s.presetBtn}
                        aria-pressed={settings.preset === p.id}
                        disabled={!!busy}
                        onClick={() => adjust({ preset: p.id, cinematic: true })}
                      >
                        <b>{p.label}</b>
                        <small>{p.tip}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div className={s.group}>
                  <div className={s.groupHead}><h3>Camera tuning</h3></div>
                  <label className={s.toggleRow}>
                    <span>Cinematic movement</span>
                    <input type="checkbox" checked={settings.cinematic} disabled={!!busy} onChange={e => adjust({ cinematic: e.target.checked })} />
                  </label>
                  {settings.cinematic && (
                    <>
                      <label className={s.sliderRow}>
                        <span>Travel</span>
                        <input type="range" min="0" max="100" disabled={!!busy} value={settings.travel} onChange={e => adjust({ travel: +e.target.value })} />
                        <b>{settings.travel}%</b>
                      </label>
                      <label className={s.sliderRow}>
                        <span>Focus height</span>
                        <input type="range" min="-40" max="40" disabled={!!busy} value={settings.focus} onChange={e => adjust({ focus: +e.target.value })} />
                        <b>{settings.focus}%</b>
                      </label>
                    </>
                  )}
                  {spatial && (
                    <label className={s.sliderRow}>
                      <span>Camera tilt</span>
                      <input type="range" min="-45" max="60" disabled={!!busy} value={settings.elevation} onChange={e => adjust({ elevation: +e.target.value })} />
                      <b>{settings.elevation}°</b>
                    </label>
                  )}
                </div>

                <div className={s.group}>
                  <div className={s.groupHead}>
                    <h3>Framing</h3>
                    <button className={s.linkBtn} disabled={!!busy} onClick={() => adjust({ x: 0, y: 0, zoom: 100 })}>Reset framing</button>
                  </div>
                  <label className={s.sliderRow}>
                    <span>Zoom</span>
                    <input type="range" min="60" max="200" disabled={!!busy} value={settings.zoom} onChange={e => adjust({ zoom: +e.target.value })} />
                    <b>{settings.zoom}%</b>
                  </label>
                  <label className={s.sliderRow}>
                    <span>Horizontal</span>
                    <input type="range" min="-50" max="50" disabled={!!busy} value={settings.x} onChange={e => adjust({ x: +e.target.value })} />
                    <b>{settings.x}%</b>
                  </label>
                  <label className={s.sliderRow}>
                    <span>Vertical</span>
                    <input type="range" min="-50" max="50" disabled={!!busy} value={settings.y} onChange={e => adjust({ y: +e.target.value })} />
                    <b>{settings.y}%</b>
                  </label>
                </div>
              </>
            )}

            {tab === "fit" && (
              <>
                {!count && (
                  <div className={s.emptyTip}>
                    <p>Upload a product photo to unlock 3D depth, category, edge colour and cutout controls.</p>
                    <small>Tip: For rings, earrings, necklaces & pendants, name files <b>front</b>, <b>back</b> or <b>side</b> for auto-selection. For full-turn 3D, upload 8–72 photos around 360°.</small>
                  </div>
                )}

                {count > 0 && mode === "jewellery" && (
                  <div className={s.group}>
                    <div className={s.groupHead}><h3>Jewellery 3D shape</h3></div>
                    <label className={s.fieldRow}>
                      <span>Category</span>
                      <select value={settings.category} disabled={!!busy} onChange={e => adjust({ category: e.target.value, thickness: profiles[e.target.value].depth })}>
                        {Object.entries(profiles).map(([id, item]) => <option key={id} value={id}>{item.label}</option>)}
                      </select>
                    </label>
                    <small className={s.hint}>{profiles[settings.category].tip}</small>
                    {count > 1 && (
                      <>
                        <label className={s.fieldRow}>
                          <span>Front photo</span>
                          <select disabled={!!busy} value={settings.face} onChange={e => adjust({ face: +e.target.value, rear: settings.rear === +e.target.value ? 0 : settings.rear })}>
                            {frames.map((f, i) => <option key={f.id} value={f.id}>{i + 1} · {f.file.name.slice(0, 18)}</option>)}
                          </select>
                        </label>
                        <label className={s.fieldRow}>
                          <span>Back photo</span>
                          <select disabled={!!busy} value={settings.rear} onChange={e => adjust({ rear: +e.target.value })}>
                            <option value={0}>Plain metal</option>
                            {frames.map((f, i) => f.id !== settings.face && <option key={f.id} value={f.id}>{i + 1} · {f.file.name.slice(0, 18)}</option>)}
                          </select>
                        </label>
                      </>
                    )}
                    {!settings.rear && (
                      <label className={s.fieldRow}>
                        <span>Back surface</span>
                        <select disabled={!!busy} value={settings.backMode || "mirror"} onChange={e => adjust({ backMode: e.target.value })}>
                          <option value="mirror">Mirror front photo</option>
                          <option value="metal">Plain metal</option>
                        </select>
                      </label>
                    )}
                    <label className={s.sliderRow}>
                      <span>Depth</span>
                      <input type="range" min="2" max="35" disabled={!!busy} value={settings.thickness} onChange={e => adjust({ thickness: +e.target.value })} />
                      <b>{settings.thickness}%</b>
                    </label>
                    <label className={s.sliderRow}>
                      <span>3D Relief</span>
                      <input type="range" min="0" max="100" disabled={!!busy} value={settings.relief ?? 60} onChange={e => adjust({ relief: +e.target.value })} />
                      <b>{settings.relief ?? 60}%</b>
                    </label>
                    {["necklace", "bracelet", "earrings"].includes(settings.category) && (
                      <label className={s.sliderRow}>
                        <span>Curve</span>
                        <input type="range" min="0" max="100" disabled={!!busy} value={settings.bend} onChange={e => adjust({ bend: +e.target.value })} />
                        <b>{settings.bend}%</b>
                      </label>
                    )}
                    <label className={s.fieldRow}>
                      <span>Edge metal</span>
                      <input type="color" disabled={!!busy} value={settings.edgeColor} onChange={e => adjust({ edgeColor: e.target.value })} />
                    </label>
                    <label className={s.sliderRow}>
                      <span>BG tolerance</span>
                      <input type="range" min="6" max="100" disabled={!!busy} value={settings.tolerance} onChange={e => adjust({ tolerance: +e.target.value })} />
                      <b>{settings.tolerance}</b>
                    </label>
                  </div>
                )}

                {count > 0 && mode === "cluster" && (
                  <div className={s.group}>
                    <div className={s.groupHead}><h3>Cluster ring 3D</h3></div>
                    <small className={s.hint}>
                      {match
                        ? `Auto-matched face photo ${match.front.index + 1}, profile photo ${match.side.index + 1}.`
                        : "Using classic band proportions with your photo mapped onto the step-cut crown & accent stones."}
                    </small>
                    <label className={s.fieldRow}>
                      <span>Metal colour</span>
                      <input type="color" disabled={!!busy} value={settings.edgeColor} onChange={e => adjust({ edgeColor: e.target.value })} />
                    </label>
                    <label className={s.sliderRow}>
                      <span>Setting scale</span>
                      <input type="range" min="85" max="115" disabled={!!busy} value={settings.headSize} onChange={e => adjust({ headSize: +e.target.value })} />
                      <b>{settings.headSize}%</b>
                    </label>
                    <label className={s.sliderRow}>
                      <span>Band thickness</span>
                      <input type="range" min="70" max="130" disabled={!!busy} value={settings.bandSize} onChange={e => adjust({ bandSize: +e.target.value })} />
                      <b>{settings.bandSize}%</b>
                    </label>
                  </div>
                )}

                {count > 0 && mode === "hull" && (
                  <div className={s.group}>
                    <div className={s.groupHead}><h3>3D reconstruction</h3></div>
                    <small className={s.hint}>Estimated surface from your full-turn photos. Adjust threshold if edges clip or background lingers.</small>
                    <label className={s.sliderRow}>
                      <span>White threshold</span>
                      <input type="range" min="185" max="255" disabled={!!busy} value={settings.white} onChange={e => adjust({ white: +e.target.value })} />
                      <b>{settings.white}</b>
                    </label>
                  </div>
                )}

                {count > 0 && mode === "clip" && (
                  <div className={s.group}>
                    <div className={s.groupHead}><h3>Trim turntable clip</h3></div>
                    <small className={s.hint}>Match start & end angles for a seamless 360° loop.</small>
                    <label className={s.sliderRow}>
                      <span>Start</span>
                      <input type="range" min="0" max={settings.end - 1} disabled={!!busy} value={settings.start} onChange={e => { resetPlayer(); adjust({ start: +e.target.value }); }} />
                      <b>{settings.start}%</b>
                    </label>
                    <label className={s.sliderRow}>
                      <span>End</span>
                      <input type="range" min={settings.start + 1} max="100" disabled={!!busy} value={settings.end} onChange={e => { phase.current = 0.999; setCursor(999); adjust({ end: +e.target.value }); }} />
                      <b>{settings.end}%</b>
                    </label>
                  </div>
                )}

                {count > 0 && !spatial && (
                  <div className={s.group}>
                    <div className={s.groupHead}><h3>Cutout cleanup</h3></div>
                    <label className={s.toggleRow}>
                      <span>Remove white border</span>
                      <input type="checkbox" checked={settings.clean} disabled={!!busy} onChange={e => adjust({ clean: e.target.checked })} />
                    </label>
                    <small className={s.hint}>Lets studio backdrop show around your item while keeping inner stone highlights safe.</small>
                  </div>
                )}

                {count > 0 && mode === "model" && (
                  <div className={s.group}>
                    <div className={s.groupHead}><h3>GLB 3D Model</h3></div>
                    <small className={s.hint}>Rendering your uploaded geometry with 3-point studio reflections. Customize backdrops, lighting & music in Look and Music tabs.</small>
                  </div>
                )}
              </>
            )}

            {tab === "music" && (
              <>
                <div className={s.group}>
                  <div className={s.groupHead}>
                    <h3>Studio soundtrack</h3>
                    <small>Royalty-free · Built-in</small>
                  </div>
                  <div className={s.trackList}>
                    {musicTracks.map(t => {
                      const active = settings.music === t.id;
                      const isPrev = previewTrack === t.id;
                      return (
                        <div key={t.id} className={s.trackCard} data-active={active}>
                          <button className={s.trackPick} disabled={!!busy} onClick={() => adjustAudio({ music: t.id })}>
                            <span className={s.trackDot} style={{ background: t.accent }} />
                            <div>
                              <b>{t.label}</b>
                              <small>{t.mood}{t.bpm ? ` · ${t.bpm} BPM` : ""}</small>
                            </div>
                          </button>
                          {t.id !== "none" && (
                            <button
                              className={s.trackPlay}
                              aria-label={isPrev ? "Stop preview" : "Preview " + t.label}
                              onClick={() => toggleTrackPreview(t.id)}
                            >
                              {isPrev ? <Pause size={14} /> : <Play size={14} />}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className={s.group}>
                  <div className={s.groupHead}><h3>Custom audio</h3></div>
                  {customAudio ? (
                    <div className={s.trackCard} data-active={settings.music === "custom"}>
                      <button className={s.trackPick} disabled={!!busy} onClick={() => adjustAudio({ music: "custom" })}>
                        <Music size={16} />
                        <div>
                          <b>{customAudio.name}</b>
                          <small>Uploaded audio · looped & trimmed</small>
                        </div>
                      </button>
                      <button className={s.trackPlay} aria-label="Preview custom audio" onClick={() => toggleTrackPreview("custom")}>
                        {previewTrack === "custom" ? <Pause size={14} /> : <Play size={14} />}
                      </button>
                      <button className={s.trackPlay} aria-label="Remove custom audio" onClick={() => { stopTrackPreview(); setCustomAudio(null); adjustAudio({ music: "luxury" }); }}>
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <button className={s.uploadAudioBtn} disabled={!!busy} onClick={() => audioInput.current.click()}>
                      <Upload size={15} /> Upload MP3 / WAV / M4A
                    </button>
                  )}
                </div>

                <div className={s.group}>
                  <div className={s.groupHead}><h3>Audio mix</h3></div>
                  <label className={s.sliderRow}>
                    <span>Volume</span>
                    <input type="range" min="0" max="100" disabled={!!busy || settings.music === "none"} value={settings.volume} onChange={e => adjustAudio({ volume: +e.target.value })} />
                    <b>{settings.volume}%</b>
                  </label>
                  <label className={s.toggleRow}>
                    <span>Smooth fade in / out</span>
                    <input type="checkbox" checked={settings.musicFade} disabled={!!busy || settings.music === "none"} onChange={e => adjustAudio({ musicFade: e.target.checked })} />
                  </label>
                  <small className={s.hint}>Music plays automatically with Preview and is encoded directly into the exported video.</small>
                </div>
              </>
            )}
          </div>
        </aside>
      </div>
    </article>
  );
}
