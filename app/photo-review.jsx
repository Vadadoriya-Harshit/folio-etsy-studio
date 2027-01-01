"use client";
import { useEffect, useRef, useState } from "react";
import { FolderOpen, FolderUp, Download, ScanEye, RotateCcw } from "lucide-react";
import { dropped } from "../lib/folders";
import { reviewFolders, archive, inspect, issues, mime, readBatch, renderPhoto } from "../lib/photo-review";
import s from "./photo-review.module.css";

const tones={Original:null,White:[255,255,255],Ivory:[250,246,238],Mist:[232,240,242]};
function Thumb({file,label}) {
  const [url,set]=useState("");
  useEffect(()=>{
    const src=URL.createObjectURL(file);
    set(src);
    return ()=>URL.revokeObjectURL(src);
  },[file]);
  return <figure>{url && <img loading="lazy" alt={label} src={url}/>}<figcaption>{label}</figcaption></figure>;
}
const changed=r=>r.edited||r.file!==r.original;

export default function PhotoReview({api}) {
  const [rows,set]=useState([]), [busy,work]=useState(""), [note,say]=useState("");
  const [filter,select]=useState("All"),[query,search]=useState(""),[page,go]=useState(0);
  const [tone,pick]=useState("Original"),[owned,confirm]=useState(false);
  const folder=useRef(),zip=useRef(),stop=useRef(false);
  useEffect(()=>()=>{stop.current=true;},[]);
  const photos=rows.filter(r=>r.photo);
  const counts={All:photos.length,"Review":photos.filter(r=>issues(r).length).length,
    Metadata:photos.filter(r=>r.metadata).length,Edited:photos.filter(changed).length};
  const visible=photos.filter(r=>(filter==="All"|| (filter==="Review"?issues(r).length:filter==="Metadata"?r.metadata:changed(r))) &&
    (r.path+" "+issues(r).join(" ")).toLowerCase().includes(query.toLowerCase()));
  const [selected,choose]=useState(null);
  const folders=reviewFolders(photos,visible);
  const index=Math.max(0,folders.findIndex(f=>f.path===selected));
  const current=folders[index];
  const rail=useRef(null);
  const pages=Math.max(1,Math.ceil((current?.items.length||0)/12)), at=Math.min(page,pages-1);
  function openFolder(f){choose(f.path);go(0);}
  useEffect(()=>{
    const list=rail.current;
    const button=list?.querySelector('[aria-current="true"]');
    if(!button)return;
    const top=button.offsetTop, bottom=top+button.offsetHeight;
    if(top<list.scrollTop || bottom>list.scrollTop+list.clientHeight) list.scrollTop=top;
  },[current?.path,index]);
  const pending=photos.filter(r=>!r.blocked&&!r.marks);
  const patch=(r,next)=>set(old=>old.map(item=>item.path===r.path?next:item));
  async function run(fn){
    if(busy)return;
    stop.current=false;work("Preparing…");say("");
    try{await fn();}catch(e){say(e.message||"Could not complete this operation.");}
    finally{work("");}
  }
  function load(input){run(async()=>{
    const batch=await readBatch(await input);
    for(const [i,r] of batch.entries()){
      if(r.photo) batch[i]=await inspect(r);
      work("Checking files · "+(i+1)+" / "+batch.length);
    }
    set(batch);choose(null);confirm(false);pick("Original");select("All");search("");go(0);
    say("Local check complete. Inspect the photos for visible marks or run the optional visual check.");
  });}
  function visuals(){run(async()=>{
    for(const [i,r] of pending.entries()){
      if(stop.current) return say("Visual check paused. Completed results are kept.");
      work("Checking visible marks · "+(i+1)+" / "+pending.length);
      const form=new FormData();
      form.append("image",await renderPhoto(r,null,true),"preview.jpg");
      const {marks}=await api("check-marks",form);
      patch(r,{...r,marks,edited:marks.length?null:r.edited});
    }
    say("Visual check finished. Review possible matches before use.");
  });}
  function apply(list){run(async()=>{
    let done=0;
    for(const [i,r] of list.entries()){
      if(stop.current)break;
      if(issues(r).length||r.blocked)continue;
      work("Editing · "+(i+1)+" / "+list.length);
      try{
        const edited=await renderPhoto(r,tones[tone]);
        patch(r,{...r,edited,tone,error:""});done++;
      }catch(e){patch(r,{...r,error:e.message});}
    }
    say(done+" photos edited. "+(list.length-done)+" skipped or unchanged. Check previews before downloading.");
  });}
  function replace(r,file){run(async()=>{
    if(!file)return;
    if(file.type!==mime(r.path))throw Error("Use a replacement in the same format as the original.");
    const next=await inspect({file,original:r.original,path:r.path,photo:true});
    if(next.blocked) throw Error("Choose a readable replacement up to 16 MP and 25 MB.");
    patch(r,{...next,originalMarks:r.file===r.original?r.marks:r.originalMarks});say("Replacement checked. The original folder path is preserved.");
  });}
  function save(){run(async()=>{
    const blob=await archive(rows,n=>work("Packing · "+n+" / "+rows.length));
    const a=document.createElement("a");
    a.href=URL.createObjectURL(blob);a.download="reviewed-products.zip";a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    say("ZIP prepared · "+rows.length+" files included. Unresolved photos are included unchanged.");
  });}
  return <section className={s.review} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy&&!rows.length)load(dropped(e.dataTransfer));}}>
    <div className={s.line}><div><h2>Photo review</h2><small>Local folder check · Originals stay on your device</small></div>
      {rows.length>0 && <><button disabled={!!busy} onClick={()=>{set([]);say("");}}>Clear batch</button>
      <button className="primary" disabled={!!busy} onClick={save}><Download size={16}/>Download ZIP</button></>}
    </div>
    <input hidden type="file" multiple webkitdirectory="" ref={folder} onChange={e=>{if(e.target.files.length)load([...e.target.files]);e.target.value="";}}/>
    <input hidden type="file" accept=".zip" ref={zip} onChange={e=>{if(e.target.files.length)load([...e.target.files]);e.target.value="";}}/>
    {!rows.length && <div className={s.drop}><FolderUp size={38}/><h3>Drop your product folders or ZIP</h3>
      <small>Check JPG, PNG and WebP photos for brand names, credits and metadata. Other files travel with your ZIP.</small>
      <div className={s.line}><button className="primary" disabled={!!busy} onClick={()=>folder.current.click()}>Choose folder</button><button disabled={!!busy} onClick={()=>zip.current.click()}>Choose ZIP</button></div>
      <small>Up to 512 MB expanded · 5,000 files</small></div>}
    {!!rows.length && <>
      <div className={s.panel}>
        <div className={s.line}><strong>{new Set(photos.map(r=>r.path.split("/").slice(0,-1).join("/"))).size} photo folders · {rows.length} files</strong>
          <button disabled={!!busy||!pending.length} onClick={visuals}><ScanEye size={16}/>Check marks across folders ({pending.length})</button>
        </div>
        <small>Optional check sends reduced previews to Gemini and uses API quota. Results can miss logos and do not establish ownership.</small>
        <div className={s.line}><label>Background <select disabled={!!busy} value={tone} onChange={e=>pick(e.target.value)}>{Object.keys(tones).map(k=><option key={k}>{k}</option>)}</select></label>
          <label><input type="checkbox" checked={owned} disabled={!!busy} onChange={e=>confirm(e.target.checked)}/> I own the photos I edit</label>
          <button disabled={!owned||!!busy||!visible.length} onClick={()=>apply(visible)}>Apply across folders ({visible.length})</button>
        </div>
        <small>Editing re-encodes copies and drops embedded metadata, including GPS. Confirm no credit or disclosure is required before editing. Background colours work on pale or transparent edges. Flagged photos stay unchanged. Replace them with your own originals. ZIP includes all files, even when filtered.</small>
      </div>
      <div className={s.line}>{Object.entries(counts).map(([k,v])=><button key={k} aria-pressed={filter===k} onClick={()=>{select(k);go(0);}}>{k} · {v}</button>)}
        <input type="search" placeholder="Folder, file or issue" aria-label="Search photos" value={query} onChange={e=>{search(e.target.value);go(0);}}/></div>
    </>}
    {(note||busy)&&<div className={s.line} role="status">{busy||note}{/^(Checking visible|Editing)/.test(busy)&&<button onClick={()=>stop.current=true}>Stop after this photo</button>}</div>}
    {!!rows.length && !visible.length && <small>No matching photos.</small>}
    {current && <div className={s.browser}>
      <div className={s.directory}>
        <strong>Folders · {folders.length}</strong>
        <div ref={rail} className={s.rail} role="group" aria-label="Photo folders">
          {folders.map(f=><button key={f.path} aria-current={current.path===f.path} onClick={()=>openFolder(f)}>
            <b>{f.name}</b>
            {f.parent && <small>{f.parent}</small>}
            <small>{f.total} {f.total===1?"photo":"photos"} · <span data-flag={!!f.flagged}>{f.flagged} to review</span></small>
          </button>)}
        </div>
      </div>
      <section className={s.files} aria-label="Selected folder">
        <div className={s.folderHead}>
          <div className={s.line}>
            <strong><FolderOpen size={18}/> {current.name}</strong>
            <button disabled={!index} onClick={()=>openFolder(folders[index-1])}>Previous folder</button>
            <button disabled={index===folders.length-1} onClick={()=>openFolder(folders[index+1])}>Next folder</button>
          </div>
          {current.parent && <small>Inside {current.parent}</small>}
          <div className={s.line}>
            <strong aria-live="polite">Folder {index+1} of {folders.length} · {current.items.length} of {current.total} photos shown · {current.flagged} to review</strong>
            <button disabled={!owned||!!busy||!current.items.some(r=>!issues(r).length)} onClick={()=>apply(current.items)}>Apply to this folder ({current.items.length})</button>
          </div>
        </div>
    <div className={s.cards}>{current.items.slice(at*12,at*12+12).map(r=><article key={r.path}>
      <strong title={r.path}>{r.path.split("/").pop()}</strong>
      <div className={s.pics}><Thumb file={r.original} label="Original"/>{changed(r)&&<Thumb file={r.edited||r.file} label={r.edited?(r.tone==="Original"?"Re-encoded":r.tone):"Replacement"}/>}</div>
      <small>{r.width && r.width+" × "+r.height+" · "}{r.metadata?"Source metadata detected":"No common metadata detected"} · {r.marks?"Visual check done":"Not visually checked"}</small>
      {issues(r).map(msg=><span className={s.issue} key={msg}>{msg}</span>)}
      {r.error&&<span className={s.issue}>{r.error}</span>}
      <div className={s.line}>
        <button disabled={!!busy||!owned||!!issues(r).length} onClick={()=>apply([r])}>Apply to copy</button>
        <button disabled={!!busy} onClick={e=>e.currentTarget.nextElementSibling.click()}>Replace</button>
        <input hidden type="file" accept={mime(r.path)} onChange={e=>{replace(r,e.target.files[0]);e.target.value="";}}/>
        {changed(r)&&<button disabled={!!busy} aria-label="Restore original" onClick={()=>run(async()=>patch(r,await inspect({file:r.original,original:r.original,path:r.path,photo:true,marks:r.file===r.original?r.marks:r.originalMarks})))}><RotateCcw size={16}/></button>}
      </div>
    </article>)}</div>
    {pages>1&&<div className={s.line}><button disabled={!at} onClick={()=>go(at-1)}>Previous</button>{at+1} / {pages}<button disabled={at+1===pages} onClick={()=>go(at+1)}>Next</button></div>}
      </section>
    </div>}
  </section>;
}
