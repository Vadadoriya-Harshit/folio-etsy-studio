"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, Scan, Rotate3D, ArrowLeft, ArrowRight, Pause, Play, Download, Plus, X, Trash2, ArrowLeftRight } from "lucide-react";
import s from "./spin.module.css";
import AngleGuide from "./angle-guide";

import { formats } from "../lib/spin-framing";
import { createPainter } from "../lib/catalog-render";
import {profiles,suggest} from "../lib/jewellery-profile";
import {readPhoto,turnPhoto,tilt} from "../lib/photo-read";
import {inspectRing,ringFit} from "../lib/ring-fit";
import {detectHoop} from "../lib/hoop";
import {signature,plan as planFor} from "../lib/spin-plan";
import {assess,accuracy} from "../lib/spin-quality";
import { fit } from "../lib/catalog-media";

const limit=72;
const defaults={ratio:"1:1",category:"pendant",face:0,rear:0,thickness:8,bend:45,tolerance:24,edgeColor:"#ffce93",headSize:100,bandSize:100,bandWidth:100,headDepth:100,metal:"", style:"pearl", cinematic:true, travel:70, focus:20, white:239, zoom:100, x:0, y:0, elevation:12 };
async function encode(frames, seconds, mode, settings, signal, progress) {
  const { Output, BufferTarget, CanvasSource, Mp4OutputFormat, WebMOutputFormat, canEncodeVideo } = await import("mediabunny");
  const canvas = document.createElement("canvas");
  const [width,height]=formats[settings.ratio];
  canvas.width=width;canvas.height=height;
  const size={width,height};
  const mp4 = await canEncodeVideo("avc", size);
  if (!mp4 && !(await canEncodeVideo("vp9", size))) throw Error("codec");
  const target = new BufferTarget();
  const output = new Output({ format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target });
  const source = new CanvasSource(canvas, { codec: mp4 ? "avc" : "vp9", bitrate: width*height>1500000?10500000:8500000 });
  output.addVideoTrack(source, { frameRate: 30 });
  await output.start();
  const painter = createPainter(canvas, frames, mode, settings);
  try {
    const ticks = seconds * 30;
    for (let j = 0; j < ticks; j++) {
      signal.throwIfAborted();
      await painter.paint(j / ticks);
      await source.add(j / 30, 1 / 30);
      if (j % 3 === 0) progress(Math.round((j + 1) * 100 / ticks));
    }
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  } finally { painter.dispose(); }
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
  const [choice, choose] = useState("jewellery");
  const [straighten, setStraighten] = useState(true);
  const [settings, configure] = useState(defaults);
  const [cursor, setCursor] = useState(0);
  const [ready, setReady] = useState(false);
  const stage = useRef(null), phase = useRef(0), painter = useRef(null);
  const count = frames.length;
  const [width,height]=formats[settings.ratio];
  const ratio=width/height;
  const previewScale=720/Math.max(width,height);
  const special = frames[0]?.kind;
  const mode = special || choice;
  const match=ringFit(frames,true);
  const [building,buildingState]=useState(false);
  function resetPlayer() {
    phase.current = 0;
    setCursor(0);
    play(false);
  }
  function adjust(patch) {
    setReady(false);
    save(null);
    warn("");
    play(false);
    configure({...settings,...patch});
  }
  function changeMode(value){
    resetPlayer();
    select(0);
    choose(value);
    setReady(false);
    warn("");
    save(null);
    if(value==="profile"){
      const found=frames.find(f=>f.hoop);
      if(found)configure({...settings,face:found.id,category:"ring"});
    }
    if(value==="jewellery" && !frames.some(f=>f.id===settings.face)){
      configure({...settings,...(suggest(frames)||{face:frames[0].id,rear:0})});
    }
  }

  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => { if (!visible) resetPlayer(); }, [visible]);
  useEffect(() => {
    if (result) return () => URL.revokeObjectURL(result.url);
  }, [result]);
  useEffect(() => {
    if (!visible || !count) return;
    setReady(false);
    buildingState(true);
    const view=createPainter(stage.current,frames,mode,settings);
    painter.current=view;
    stage.current.getContext("2d").clearRect(0,0,stage.current.width,stage.current.height);
    view.paint(phase.current).then(()=>{
      if(painter.current===view) setReady(true);
    }).catch(e=>{
      if(painter.current!==view) return;
      if(/webgl|context lost/i.test(e.message)) warn("WebGL 2 is unavailable. Enable browser graphics acceleration and restart your browser.");
      else if(e.message==="outline") warn("Could not get a continuous outline. Adjust background tolerance or use a clear front photo on a plain background.");
      else if(e.message==="rear-outline") warn("Could not separate the back photo. Select Plain metal under Back photo or use a clearer reverse view.");
      else if(e.message==="background") warn("Use a white or transparent background with space around the product. Try adjusting the white threshold.");
      else if(e.message==="alignment") warn("Check photo order, camera height and centre of rotation.");
      else if(mode==="model") warn("Use a self-contained GLB 2.0 with embedded textures.");
      else if(e.name==="ChunkLoadError") warn("The 3D tools failed to load. Refresh the page and retry.");
      else warn("Could not build the 3D preview. Try a clear front photo with the entire product visible.");
      if(mode!=="showcase" && mode!=="model" && mode!=="clip" && !/webgl|context lost|ChunkLoad/i.test(e.message+e.name)){
        choose("showcase");
        warn("3D could not be built from this photo, so the video uses Showcase: your real photo with a gentle tilt, a sweep of light and glints.");
      }
    }).finally(()=>{if(painter.current===view) buildingState(false);});
    return ()=>{painter.current=null;view.dispose();};
  },[visible,count,frames,mode,settings]);

  function seek(t){
    play(false);
    phase.current=t;
    setCursor(Math.round(t*1000));
    const view=painter.current;
    view?.paint(t).then(i=>{if(view===painter.current && mode==="hull" && i!=null) select(i);}).catch(()=>warn("Cannot display this frame."));
  }
  useEffect(()=>{
    if(!playing || !ready || !visible) return;
    const view=painter.current;
    let id,stopped=false,start;
    async function tick(now){
      start ??= now-phase.current*seconds*1000;
      try{
        const t=((now-start)/(seconds*1000))%1;
        const at=await view.paint(t);
        if(stopped) return;
        phase.current=t;
        setCursor(Math.floor(t*1000));
        if(at!=null && mode==="hull") select(at);
        id=requestAnimationFrame(tick);
      }catch{
        if(!stopped){play(false);warn("Unable to play this frame.");}
      }
    }
    id=requestAnimationFrame(tick);
    return ()=>{stopped=true;cancelAnimationFrame(id);};
  },[visible,playing,ready,seconds]);

  function update(next,at=0){
    warn("");
    resetPlayer();
    save(null);
    setReady(false);
    if(!next.length){
      choose("jewellery");
      configure(defaults);
    } else if(!next[0].kind){
      const lostModel=(choice==="cluster" && !ringFit(next,true)) || (choice==="profile" && !next.some(f=>f.hoop)) || (choice==="hull" && next.length<8);
      if(lostModel) choose("jewellery");
      if(lostModel || choice==="jewellery"){
        configure(previous=>{
          if(!next.some(f=>f.id===previous.face)){
            return {...previous,...(suggest(next)||{face:next[0].id,rear:0})};
          }
          return previous.rear && !next.some(f=>f.id===previous.rear)?{...previous,rear:0}:previous;
        });
      }
    }
    if(next.length>1 && choice==="hull" && next.length>=8){
      phase.current=at/next.length;
      setCursor(Math.round(phase.current*1000));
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

    if(Array.from(files).some(f=>f.type?.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(f.name)))
      return warn("Use jewellery photos or a GLB model to create a 3D spin.");
    const media=Array.from(files).filter(f=>/\.glb$/i.test(f.name));
    if(special || (media.length && (count || files.length!==1))) return warn("Use one GLB or product photos. Clear the current source to switch.");
    if(media.length){
      const file=media[0], kind="model";
      if(file.size>40*1024*1024) return warn("Use a GLB up to 40 MB.");
      warn("");
      update([{file,kind}]);
      return;
    }
    if (files.length + count > limit) return warn("Choose up to 72 photos in total.");
    const controller = job.current = new AbortController();
    resetPlayer();
    warn("");
    const accepted = [], rejected = [];
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 112;
    const sorted = Array.from(files).sort((a,b) => a.name.localeCompare(b.name, "en", { numeric: true }));
    try {
      for (const file of sorted) {
        if (controller.signal.aborted) return;
        status("Reading photo " + (accepted.length + rejected.length + 1) + " of " + sorted.length);
        try {
          if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 20 * 1024 ** 2) throw Error();
          let bitmap=await createImageBitmap(file), used=file, turned=0;
          try {
            let read=readPhoto(bitmap,settings.tolerance);
            if(straighten && read.shape && !read.measurement && !read.hoop && read.found){
              const t=tilt({...read.found},read.w,read.h);
              if(t){
                const rotated=await turnPhoto(bitmap,t,read.scale);
                const blob=await new Promise(r=>rotated.toBlob(r,"image/png"));
                if(blob){
                  const next=await createImageBitmap(blob);
                  const again=readPhoto(next,settings.tolerance);
                  // keep the straightened photo only when its cut-out is at least as good
                  if(again.shape && (again.quality?.score||0)>=(read.quality?.score||0)-2){
                    bitmap.close(); bitmap=next; read=again; turned=t.degrees;
                    used=new File([blob],file.name.replace(/\.\w+$/,"")+".png",{type:"image/png"});
                  }else next.close();
                }
              }
            }
            var {measurement,shape,quality,hoop,sig}=read;
            var bitmapAspect=bitmap.width/bitmap.height;
            fit(canvas.getContext("2d"),bitmap);
          } finally { bitmap.close(); }
          accepted.push({aspect:bitmapAspect,hoop,sig,measurement,outline:shape,quality,file:used,turned,id:++serial.current,src:canvas.toDataURL("image/png")});
        } catch {
          rejected.push(file.name);
        }
      }
      if (controller.signal.aborted) return;
      if (accepted.length) {
        const combined=[...frames,...accepted];
        const fit=ringFit(combined,true);
        const fullTurn=combined.length>=8 && (!rejected.length || choice==="hull");
        const decided=planFor(combined,{fullTurn});
        const nextMode=decided.mode;
        const local=suggest(combined);
        const face=fit ? combined[fit.front.index] :
          combined.find(f=>f.id===decided.face) || combined[0];
        update(combined);
        configure({...settings,...local,face:face.id,rear:decided.rear||(local?.rear===face.id?0:local?.rear||0)});
        choose(nextMode);
      }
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
      const { blob, ext } = await encode(frames, seconds, mode, settings, controller.signal, n => status("Encoding " + n + "%"));
      if (!controller.signal.aborted) save({ url: URL.createObjectURL(blob), ext });
    } catch (e) {
      if (!controller.signal.aborted) warn("Video export failed. Try a current desktop Chrome or Edge browser on HTTPS or localhost.");
    } finally {
      job.current = null;
      status("");
    }
  }

  if (!visible) return null;
  return <article className={s.maker} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); add(e.dataTransfer.files); }}>
    <input hidden ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,.glb" onChange={e => { add(e.target.files); e.target.value = ""; }} />
    <div className={s.head}><h1>3D 360° video</h1><small>On-device 3D · Photos stay in your browser</small></div>
    <div className={s.grid}>
      <div className={s.viewer}>
      <div className={s.panel}>
        {count ? <>
          <div className={s.toolbar}>
            <select aria-label="Video aspect ratio" disabled={!!busy} value={settings.ratio} onChange={e=>adjust({ratio:e.target.value,zoom:100,x:0,y:0})}>
              <option value="1:1">1:1 Square</option>
              <option value="4:5">4:5 Portrait</option>
              <option value="9:16">9:16 Vertical</option>
              <option value="16:9">16:9 Wide</option>
            </select>
            <button disabled={!!busy} onClick={()=>adjust({x:0,y:0,zoom:100})} title="Centre and fit the product"><Scan/>Fit</button>
            <button disabled={!!busy} onClick={()=>{resetPlayer();adjust({x:0,y:0,zoom:100,travel:defaults.travel,elevation:defaults.elevation,focus:defaults.focus,cinematic:true});}} title="Reset camera and framing"><RotateCcw/>Reset</button>
            <button className={s.remove} aria-label="Clear media" title="Clear media" disabled={!!busy} onClick={()=>{update([]);warn("");}}><Trash2/></button>
          </div>
          <canvas ref={stage} className={s.stage} style={{"--ratio":ratio}} width={Math.round(width*previewScale)} height={Math.round(height*previewScale)} aria-label="Product preview"/>
          <div className={s.bar}>
            <button disabled={!!busy || !ready} aria-label={playing?"Pause":"Play"} onClick={()=>play(!playing)}>{playing?<Pause/>:<Play/>}</button>
            <input type="range" aria-label="Preview position" disabled={!ready || !!busy} min="0" max="999" value={Math.min(999,cursor)} onChange={e=>seek(+e.target.value/1000)}/>
            <b>{Math.floor(cursor/10)}%</b>
          </div>
          <small>{special?frames[0].file.name:mode==="showcase"?"Showcase · single photo":"Estimated 3D · 360°"} · {ready?"Preview":building?mode==="hull"?"Reconstructing 3D surface…":"Preparing preview":"Preview unavailable"}</small>
        </> : <button className={s.drop} disabled={!!busy} onClick={() => input.current.click()}>
          <Rotate3D size={58}/><strong>Drop your product media</strong>
          <span>Choose jewellery photos or a GLB model</span>
          <small>GLB · JPG · PNG · WebP</small>
        </button>}
        {!count && <AngleGuide count={0}/>}
      </div>
      <div className={s.exportRow}>
        <label className={s.head}>Duration<select aria-label="Duration" value={seconds} disabled={!!busy} onChange={e => { duration(+e.target.value); save(null); }}>
          {[3,6,9,12,15].map(n => <option key={n} value={n}>{n} seconds</option>)}
        </select></label>
        <small>{width} × {height} · Silent · MP4 where available, otherwise WebM</small>
        {error && <p role="alert">{error}</p>}
        {busy ? <div className={s.head}><span role="status">{busy}</span><button onClick={() => job.current?.abort()}>Cancel</button></div>
          : result ? <a className={s.download} href={result.url} download={"product-360."+result.ext}><Download/> Download {result.ext.toUpperCase()}</a>
          : <button className="primary" disabled={!count || !ready} onClick={render}>{!count ? "Choose media first" : "Create video"}</button>}

      </div>
      </div>
      <div className={s.panel}>
        <div className={s.head}><h2>{!count?"Create a 360° spin":special?"Your 3D model":"Jewellery studio"}</h2>
          {!special && <button disabled={!!busy || count===limit} onClick={()=>input.current.click()}><Plus/>{count?"Add photos":"Choose media"}</button>}</div>
        {!!count && !special && <AngleGuide count={count}/>}
        {(()=>{
              const main=frames.find(f=>f.id===settings.face)||frames[0];
              const q=main?.quality;
              if(!q) return null;
              const a=accuracy({photos:frames.length,hasBack:!!settings.rear,fullTurn:mode==="hull"});
              const tone=q.level==="good"?"#1f8a4c":q.level==="fair"?"#b7791f":"#c53030";
              return <div role="status" style={{border:"1px solid var(--line)",borderLeft:"4px solid "+tone,borderRadius:12,padding:"10px 12px",margin:"8px 0",fontSize:13,display:"grid",gap:4}}>
                <b style={{color:tone}}>Photo check: {q.score}/100 · {q.level==="good"?"good for 3D":q.level==="fair"?"usable, can be better":"retake recommended"}</b>
                {mode==="showcase" ? <span>Showcase keeps your real photo. Nothing is invented or estimated.</span> : <span>Front: {a.front}. Sides: {a.sides}. Back: {a.back}.</span>}
                {q.tips.slice(0,3).map((t,i)=><span key={i}>• {t}</span>)}
                {(()=>{const d=planFor(frames,{fullTurn:mode==="hull"});return d && [...d.notes,...d.missing.slice(0,2)].map((t,i)=><span key={"p"+i}>{i<d.notes.length?"✓ ":"+ "}{t}</span>);})()}
                {frames.some(f=>f.turned) && <span>✓ Straightened {frames.filter(f=>f.turned).map(f=>Math.abs(f.turned).toFixed(1)+"°").join(", ")}. The photo was only turned, nothing was added.</span>}
                {mode!=="showcase" && <small>{a.note}</small>}
              </div>;
            })()}
        {!count && <label style={{display:"flex",gap:8,alignItems:"center",fontSize:13,margin:"4px 0"}}>
          <input type="checkbox" checked={straighten} onChange={e=>setStraighten(e.target.checked)} style={{width:"auto"}}/>
          Straighten tilted photos before building (only turns the photo)
        </label>}
        {!count && <>
          <h2>Camera setup</h2>
          <p>Centre the whole piece on a plain white background. Keep the lens level, with the same zoom and lighting for every shot. Rotate only the product.</p>
          <p>Use 8–72 evenly spaced photos for <b>3D from a full turn</b>. For more detail, try 12 shots at 30° or 24 at 15°. Check the preview before exporting. The 3D shape is estimated.</p>
          <small>Only have a few photos? Name them front, back and side. For rings, show the full band from the side. Hidden details may be estimated or a single photo may use Showcase.</small>
          <small>Already have a model? Choose a self-contained GLB up to 40 MB.</small>
        </>}
        {count>0 && <>
          {!special && <>
            <label className={s.head}>3D model<select value={choice} disabled={!!busy} onChange={e=>changeMode(e.target.value)}>
              <option value="jewellery">Jewellery · estimated 3D</option>
              <option value="showcase">Showcase · real photo, no 3D</option>
              {frames.some(f=>f.hoop) && <option value="profile">Ring from side view · estimated 3D</option>}
              {match && <option value="cluster">Photo-fitted ring · estimated 3D</option>}
              {count>=8 && <option value="hull">3D from a full turn</option>}
            </select></label>
          </>}
          {mode==="jewellery" && <>
            <label className={s.head}>Category<select value={settings.category} disabled={!!busy} onChange={e=>adjust({category:e.target.value,thickness:profiles[e.target.value].depth})}>
              {Object.entries(profiles).map(([id,item])=><option key={id} value={id}>{item.label}</option>)}
            </select></label>
            
            <small>{profiles[settings.category].tip} Check the suggested category and depth. Hidden surfaces are estimated.</small>
            {count>1 && <>
              <label className={s.head}>Front photo<select disabled={!!busy} value={settings.face} onChange={e=>adjust({face:+e.target.value,rear:settings.rear===+e.target.value?0:settings.rear})}>
                {frames.map((f,i)=><option key={f.id} value={f.id}>{i+1} · {f.file.name.slice(0,18)}</option>)}
              </select></label>
              <label className={s.head}>Back photo<select disabled={!!busy} value={settings.rear} onChange={e=>adjust({rear:+e.target.value})}>
                <option value={0}>Plain metal</option>
                {frames.map((f,i)=>f.id!==settings.face && <option key={f.id} value={f.id}>{i+1} · {f.file.name.slice(0,18)}</option>)}
              </select></label>
            </>}
            <small>{settings.rear?"Use a back view taken at the same height with the top still upright.":"No back photo selected. The reverse uses the edge colour."}</small>
            <label className={s.bar}>Depth<input type="range" min="2" max="35" disabled={!!busy} value={settings.thickness} onChange={e=>adjust({thickness:+e.target.value})}/>{settings.thickness}%</label>
            {["necklace","bracelet","earrings"].includes(settings.category) && <label className={s.bar}>Curve<input type="range" min="0" max="100" disabled={!!busy} value={settings.bend} onChange={e=>adjust({bend:+e.target.value})}/>{settings.bend}%</label>}
            <label className={s.head}>Edge colour<input type="color" disabled={!!busy} value={settings.edgeColor} onChange={e=>adjust({edgeColor:e.target.value})}/></label>
            <label className={s.bar}>Background tolerance<input type="range" min="6" max="100" disabled={!!busy} value={settings.tolerance} onChange={e=>adjust({tolerance:+e.target.value})}/>{settings.tolerance}</label>
          </>}
            <label className={s.head}>Camera path<select disabled={!!busy} value={settings.cinematic?"cinematic":"steady"} onChange={e=>adjust({cinematic:e.target.value==="cinematic"})}>
              <option value="cinematic">Cinematic orbit</option>
              <option value="steady">Steady orbit</option>
            </select></label>
            {settings.cinematic && <>
              <label className={s.bar}>Camera travel<input type="range" disabled={!!busy} value={settings.travel} onChange={e=>adjust({travel:+e.target.value})}/>{settings.travel}%</label>
              <label className={s.bar}>Focus height<input type="range" disabled={!!busy} min="-40" max="40" value={settings.focus} onChange={e=>adjust({focus:+e.target.value})}/>{settings.focus}%</label>
            </>}
          {mode==="profile" && <>
            <small>Estimated ring · the band is rebuilt as a round hoop from the finger opening in your photo. Band width and the depth of the setting are estimates and the reverse is plain metal. Check them before listing.</small>
            <label className={s.head}>Metal colour<input type="color" disabled={!!busy} value={settings.metal||settings.edgeColor} onChange={e=>adjust({metal:e.target.value})}/></label>
            <label className={s.bar}>Band width<input type="range" min="60" max="180" disabled={!!busy} value={settings.bandWidth} onChange={e=>adjust({bandWidth:+e.target.value})}/>{settings.bandWidth}%</label>
            <label className={s.bar}>Setting depth<input type="range" min="40" max="160" disabled={!!busy} value={settings.headDepth} onChange={e=>adjust({headDepth:+e.target.value})}/>{settings.headDepth}%</label>
          </>}
          {mode==="cluster" && match && <>
            <small>Estimated cluster ring · Face photo {match.front.index+1}, {match.side ? "profile photo "+(match.side.index+1)+"." : "band estimated. Add a side view showing the full band for a closer fit."} The front texture comes from your photo. Check the estimated depth and reverse before listing.</small>
            <label className={s.head}>Metal colour<input type="color" disabled={!!busy} value={settings.edgeColor} onChange={e=>adjust({edgeColor:e.target.value})}/></label>
            <label className={s.bar}>Setting scale<input type="range" min="85" max="110" disabled={!!busy} value={settings.headSize} onChange={e=>adjust({headSize:+e.target.value})}/>{settings.headSize}%</label>
            <label className={s.bar}>Band thickness<input type="range" min="70" max="130" disabled={!!busy} value={settings.bandSize} onChange={e=>adjust({bandSize:+e.target.value})}/>{settings.bandSize}%</label>
          </>}
          {mode==="hull" && <>
            <small>Estimated 3D surface from your photos. Inspect the setting and openings before export. If the shape is wrong, check the angle order or select Jewellery.</small>
            <label className={s.bar}>White threshold<input type="range" disabled={!!busy} min="185" max="255" value={settings.white} onChange={e=>adjust({white:+e.target.value})}/>{settings.white}</label>
          </>}
          <label className={s.bar}>Tilt adjustment<input type="range" disabled={!!busy} min="-57" max="48" value={settings.elevation-defaults.elevation} onChange={e=>adjust({elevation:defaults.elevation+Number(e.target.value)})}/>{settings.elevation-defaults.elevation}°</label>
          <label className={s.head}>Background<select value={settings.style} disabled={!!busy} onChange={e=>adjust({style:e.target.value})}>
            <option value="white">Pure white</option><option value="pearl">Studio pearl</option><option value="sand">Warm ivory</option><option value="slate">Charcoal</option>
          </select></label>
          <label className={s.bar}>Zoom<input type="range" disabled={!!busy} min="60" max="200" value={settings.zoom} onChange={e=>adjust({zoom:+e.target.value})}/>{settings.zoom}%</label>
          {(settings.zoom>100 || settings.x!==0 || settings.y!==0) && <small>Manual framing may crop the product. Check a full turn or use Fit.</small>}
          <details><summary>Adjust position</summary>
            {["x","y"].map(axis=><label key={axis} className={s.bar}>{axis==="x"?"Horizontal":"Vertical"}<input type="range" disabled={!!busy} min="-50" max="50" value={settings[axis]} onChange={e=>adjust({[axis]:+e.target.value})}/>{settings[axis]}%</label>)}

          </details>
        </>}
        {!special && count>0 && <div className={s.strip}>
          {frames.map((frame,i)=><div className={s.frameTile} key={frame.id}>
            <button title={frame.file.name} disabled={!!busy} aria-label={"Select angle "+(i+1)}
              aria-pressed={index===i} onClick={()=>mode==="hull"?seek(i/count):select(i)}>
              <img src={frame.src} alt=""/>{i+1}
            </button>
            <button className={s.frameRemove} disabled={!!busy} aria-label={"Remove angle "+(i+1)}
              onClick={()=>update(frames.filter((_,j)=>j!==i),Math.max(0,index-(i<=index?1:0)))}><X/></button>
          </div>)}
          <button disabled={!!busy || count>=limit} aria-label="Add more angles" onClick={()=>input.current.click()}><Plus/>Add</button>
        </div>}
        {count > 1 && <>
          <div className={s.bar}>
            <button aria-label="Move earlier" disabled={!!busy || !index} onClick={() => move(index-1)}><ArrowLeft/></button>
            <button aria-label="Move later" disabled={!!busy || index===count-1} onClick={() => move(index+1)}><ArrowRight/></button>
            <button disabled={!!busy || count < 2} onClick={() => update([...frames].reverse())}><ArrowLeftRight/>Reverse</button>
            <button aria-label="Remove selected photo" disabled={!!busy} onClick={() => update(frames.filter((_,i) => i!==index), Math.max(0,index-1))}><Trash2/></button>
          </div>
        </>}
      </div>
    </div>
  </article>;
}
