"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, Scan, Rotate3D, ArrowLeft, ArrowRight, Pause, Play, Download, Plus, Trash2, ArrowLeftRight } from "lucide-react";
import s from "./spin.module.css";

import { formats } from "../lib/spin-framing";
import { createPainter } from "../lib/catalog-render";
import {outline,profiles,suggest} from "../lib/jewellery-profile";
import {inspectRing,ringFit} from "../lib/ring-fit";
import { fit } from "../lib/catalog-media";

const limit=72;
const defaults={ratio:"1:1",category:"pendant",face:0,rear:0,thickness:8,bend:45,tolerance:24,edgeColor:"#e8ce96",headSize:100,bandSize:100, style:"pearl", cinematic:true, travel:70, focus:20, white:239, zoom:100, x:0, y:0, clean:false, start:0, end:100, elevation:12 };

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
  const [choice, choose] = useState("original");
  const [settings, configure] = useState(defaults);
  const [cursor, setCursor] = useState(0);
  const [ready, setReady] = useState(false);
  const stage = useRef(null), phase = useRef(0), painter = useRef(null);
  const count = frames.length;
  const [width,height]=formats[settings.ratio];
  const ratio=width/height;
  const previewScale=720/Math.max(width,height);
  const special = frames[0]?.kind;
  const mode = special || (count===1 && choice!=="jewellery" ? "detail" : choice);
  const match=ringFit(frames);
  const spatial=mode==="jewellery" || mode==="cluster" || mode==="model" || mode==="hull";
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
      if(painter.current===view) warn(mode==="jewellery" ? "Could not isolate the jewellery. Try a plain contrasting background or transparent PNG, check both selected photos and adjust background tolerance. WebGL 2 is required." : mode==="hull" ?
        (e.message==="background"?"Use a white or transparent background, with space around the product. Try adjusting the white threshold.":e.message==="alignment"?"The silhouettes do not line up. Check angle order, camera height and the centre of rotation.":"3D preview failed. Check WebGL 2 support and your photo set.") : mode==="model"?"Cannot display this model. Use a self-contained GLB 2.0 with embedded textures and enable WebGL 2.":"Cannot open the media. Use a supported photo or a short H.264 MP4.");
    }).finally(()=>{if(painter.current===view) buildingState(false);});
    return ()=>{painter.current=null;view.dispose();};
  },[visible,count,frames,mode,settings]);

  function seek(t){
    play(false);
    phase.current=t;
    setCursor(Math.round(t*1000));
    const view=painter.current;
    view?.paint(t).then(i=>{if(view===painter.current && i!=null) select(i);}).catch(()=>warn("Cannot display this frame."));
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
        if(at!=null && mode!=="jewellery") select(at);
        id=requestAnimationFrame(tick);
      }catch{
        if(!stopped){play(false);warn("Unable to play this frame.");}
      }
    }
    id=requestAnimationFrame(tick);
    return ()=>{stopped=true;cancelAnimationFrame(id);};
  },[visible,playing,ready,seconds]);

  function update(next,at=0){
    resetPlayer();
    save(null);
    setReady(false);
    if(next.length && choice==="jewellery"){
      const face=next.some(f=>f.id===settings.face)?settings.face:next[0].id;
      const rear=next.some(f=>f.id===settings.rear && f.id!==face)?settings.rear:0;
      if(face!==settings.face || rear!==settings.rear) configure({...settings,face,rear});
    }
    if(choice==="cluster" && !ringFit(next))choose("original");
    if(next.length<8 && choice==="hull")choose("original");
    if(!next.length){choose("original");configure(defaults);}
    if(next.length>1 && choice!=="jewellery"){
      phase.current=choice==="sweep"?Math.acos(1-2*at/(next.length-1))/(2*Math.PI):at/next.length;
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
    const media=Array.from(files).filter(f=>/\.(glb|mp4|mov|webm)$/i.test(f.name));
    if(special || (media.length && (count || files.length!==1))) return warn("Use one video, one GLB or a sequence of photos. Clear the current source to switch.");
    if(media.length){
      const file=media[0], kind=/\.glb$/i.test(file.name)?"model":"clip";
      if(file.size>(kind==="clip"?250:40)*1024*1024) return warn("Use a video up to 250 MB or a GLB up to 40 MB.");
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
          const bitmap=await createImageBitmap(file);
          const bitmapAspect=bitmap.width/bitmap.height;
          let measurement,shape;
          try {
            const probe=document.createElement("canvas");
            probe.width=320;
            probe.height=Math.min(640,Math.max(1,Math.round(320*bitmap.height/bitmap.width)));
            const ctx=probe.getContext("2d");
            ctx.drawImage(bitmap,0,0,320,probe.height);
            const data=ctx.getImageData(0,0,320,probe.height).data;
            measurement=inspectRing(data,320,probe.height);
            try{
              const {category,width,height,coverage}=outline(data,320,probe.height);
              shape={category,width,height,coverage};
            }catch{ /* On-hand or lifestyle photos can still be used in other modes. */ }
            fit(canvas.getContext("2d"),bitmap);
          } finally { bitmap.close(); }
          accepted.push({aspect:bitmapAspect,measurement,outline:shape,file,id:++serial.current,src:canvas.toDataURL("image/png")});
        } catch {
          rejected.push(file.name);
        }
      }
      if (controller.signal.aborted) return;
      if (accepted.length) {
        const combined=[...frames,...accepted];
        if(combined.length<8 && ringFit(combined)) choose("cluster");
        else if(combined.length<8 && (!count || choice==="jewellery")){
          const result=suggest(combined);
          if(result){
            choose("jewellery");
            configure({...settings,...result,...(count?{category:settings.category,thickness:settings.thickness,face:settings.face,rear:settings.rear||result.rear}:{})});
          }
        }
        if (count < 8 && accepted.length + count >= 8 && !rejected.length) choose("hull");
        update([...frames, ...accepted]);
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
    <input hidden ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,.mp4,.mov,.webm,.glb" onChange={e => { add(e.target.files); e.target.value = ""; }} />
    <div className={s.head}><h1>Product spin</h1><small>Local processing · No AI</small></div>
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
            <b>{spatial?Math.floor(cursor/10)+"%":count>1?(index+1)+" / "+count:(cursor*seconds/1000).toFixed(1)+" s"}</b>
          </div>
          <small>{special?frames[0].file.name:"Original product photography"} · {ready?"Preview":building?mode==="hull"?"Reconstructing 3D surface…":"Preparing preview":"Preview unavailable"}</small>
        </> : <button className={s.drop} disabled={!!busy} onClick={() => input.current.click()}>
          <Rotate3D size={58}/><strong>Drop your product media</strong>
          <span>Choose a turntable video, GLB or photos</span>
          <small>MP4 · MOV · WebM · GLB · JPG · PNG · WebP</small>
        </button>}
      </div>
      <div className={s.exportRow}>
        <label className={s.head}>Duration<select aria-label="Duration" value={seconds} disabled={!!busy} onChange={e => { duration(+e.target.value); save(null); }}>
          {[3,6,9,12,15].map(n => <option key={n} value={n}>{n} seconds</option>)}
        </select></label>
        <small>{width} × {height} · Silent · MP4 where available, otherwise WebM</small>
        {error && <p role="alert">{error}</p>}
        {busy ? <div className={s.head}><span role="status">{busy}</span><button onClick={() => job.current?.abort()}>Cancel</button></div>
          : result ? <a className={s.download} href={result.url} download={(mode==="detail"?"product-detail.":"product-view.")+result.ext}><Download/> Download {result.ext.toUpperCase()}</a>
          : <button className="primary" disabled={!count || !ready} onClick={render}>{!count ? "Choose media first" : "Create video"}</button>}

      </div>
      </div>
      <div className={s.panel}>
        <div className={s.head}><h2>{!count?"Capture a full turn":mode==="clip"?"Turntable video":mode==="model"?"Your 3D model":mode==="jewellery"?"Jewellery studio":count===1?"Photo showcase":"Photo sequence"}</h2>
          {!special && <button disabled={!!busy || count===limit} onClick={()=>input.current.click()}><Plus/>{count?"Add photos":"Choose media"}</button>}</div>
        {!count && <>
          <p>For rings, earrings, bracelets, necklaces and pendants, start with a clear front view. Add a matching reverse view for back detail. Name files front, back and side for automatic selection.</p>
          <p>Keep your phone steady and rotate the product once on a plain background. Upload a clip up to 60 seconds and 250 MB.</p>
          <p>Already have a 3D model? Use a self-contained GLB up to 40 MB. For photo reconstruction, capture 8–72 evenly spaced views around a full circle. Use a fixed level camera, white background and centred product. Number files in rotation order.</p>
          <small>For a rectangular coloured cluster ring, try a straight face photo and a side photo showing the entire band. Single-photo 3D views have estimated depth and a plain reverse.</small>
        </>}
        {count>0 && <>
          {!special && <>
            <label className={s.head}>Motion<select value={count===1 && mode==="detail"?"original":choice} disabled={!!busy} onChange={e=>changeMode(e.target.value)}>
              <option value="jewellery">Jewellery · estimated 3D</option>
              {match && <option value="cluster">Cluster ring · estimated 3D</option>}
              {count>=8 && <option value="hull">3D from a full turn</option>}
              <option value="original">{count===1?"Photo close-up":"Original views"}</option>
              {count>1 && <option value="sweep">Forward and back</option>}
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
          {mode==="detail" && <p>Gentle close-up of your photo. Add views of the other sides or use a full-turn clip for a 360° spin.</p>}
          {mode==="clip" && <>
            <small>Trim to one complete turn. Check that the start and end match.</small>
            <label className={s.bar}>Start<input type="range" disabled={!!busy} min="0" max={settings.end-1} value={settings.start} onChange={e=>{resetPlayer();adjust({start:+e.target.value});}}/>{settings.start}%</label>
            <label className={s.bar}>End<input type="range" disabled={!!busy} min={settings.start+1} max="100" value={settings.end} onChange={e=>{phase.current=.999;setCursor(999);adjust({end:+e.target.value});}}/>{settings.end}%</label>
          </>}
          {(spatial || mode==="clip" || mode==="detail") && <>
            <label className={s.head}>Camera path<select disabled={!!busy} value={settings.cinematic?"cinematic":"steady"} onChange={e=>adjust({cinematic:e.target.value==="cinematic"})}>
              <option value="cinematic">{spatial?"Cinematic orbit":"Detail close-up"}</option>
              <option value="steady">{spatial?"Steady orbit":"Fixed framing"}</option>
            </select></label>
            {settings.cinematic && <>
              <label className={s.bar}>Camera travel<input type="range" disabled={!!busy} value={settings.travel} onChange={e=>adjust({travel:+e.target.value})}/>{settings.travel}%</label>
              <label className={s.bar}>Focus height<input type="range" disabled={!!busy} min="-40" max="40" value={settings.focus} onChange={e=>adjust({focus:+e.target.value})}/>{settings.focus}%</label>
            </>}
          </>}
          {mode==="cluster" && match && <>
            <small>Estimated cluster ring · Face photo {match.front.index+1}, profile photo {match.side.index+1}. Uses a rectangular centre with paired side clusters. Compare the setting and unseen surfaces with your item before listing.</small>
            <label className={s.bar}>Setting scale<input type="range" min="85" max="110" disabled={!!busy} value={settings.headSize} onChange={e=>adjust({headSize:+e.target.value})}/>{settings.headSize}%</label>
            <label className={s.bar}>Band thickness<input type="range" min="70" max="130" disabled={!!busy} value={settings.bandSize} onChange={e=>adjust({bandSize:+e.target.value})}/>{settings.bandSize}%</label>
          </>}
          {mode==="hull" && <>
            <small>Estimated 3D surface from your photos. Inspect the setting and openings before export. If the shape is wrong, switch Motion to original views.</small>
            <label className={s.bar}>White threshold<input type="range" disabled={!!busy} min="185" max="255" value={settings.white} onChange={e=>adjust({white:+e.target.value})}/>{settings.white}</label>
          </>}
          {spatial && <label className={s.bar}>Camera tilt<input type="range" disabled={!!busy} min="-45" max="60" value={settings.elevation} onChange={e=>adjust({elevation:+e.target.value})}/>{settings.elevation}°</label>}
          <label className={s.head}>Background<select value={settings.style} disabled={!!busy} onChange={e=>adjust({style:e.target.value})}>
            <option value="white">Pure white</option><option value="pearl">Studio pearl</option><option value="sand">Warm ivory</option><option value="slate">Charcoal</option>
          </select></label>
          {!spatial ? <>
            <label className={s.head}>Remove white edges<input type="checkbox" checked={settings.clean} disabled={!!busy} onChange={e=>adjust({clean:e.target.checked})}/></label>
            <small>Background shows through transparent areas and margins. White removal can affect light jewellery. Inspect highlights before export.</small>
          </> : null}
          <label className={s.bar}>Zoom<input type="range" disabled={!!busy} min="60" max="200" value={settings.zoom} onChange={e=>adjust({zoom:+e.target.value})}/>{settings.zoom}%</label>
          {(settings.zoom>100 || settings.x!==0 || settings.y!==0) && <small>Manual framing may crop the product. Check a full turn or use Fit.</small>}
          <details><summary>Adjust position</summary>
            {["x","y"].map(axis=><label key={axis} className={s.bar}>{axis==="x"?"Horizontal":"Vertical"}<input type="range" disabled={!!busy} min="-50" max="50" value={settings[axis]} onChange={e=>adjust({[axis]:+e.target.value})}/>{settings[axis]}%</label>)}

          </details>
        </>}
        {count > 1 && <>
          <div className={s.strip}>{frames.map((frame,i) => <button key={frame.id} title={frame.file.name} aria-label={"Select angle " + (i+1)} aria-pressed={index===i} onClick={() => { if(mode==="jewellery"){select(i);return;} seek(mode==="sweep"?Math.acos(1-2*i/(count-1))/(2*Math.PI):i/count); }}><img src={frame.src} alt=""/>{i+1}</button>)}</div>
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
