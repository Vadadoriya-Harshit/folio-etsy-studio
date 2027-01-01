"use client";
import { useEffect, useRef, useState } from "react";
import { Plus, RefreshCw, X, AlertTriangle } from "lucide-react";
import css from "./photo-actions.module.css";

export function PhotoGrid({ pics, current, select, change, multiple=false, disabled=false,
  addDisabled=false, local=false, live=false, name, hint, canReplace=true, ready=true }) {
  const picker = useRef(null), target = useRef(null), dialog = useRef(null);
  const [remove,setRemove] = useState(null);
  const [error,setError] = useState("");
  const position = pics.findIndex(p=>p.key===remove);
  const last = !local && pics.length<=1;
  const full = pics.length>=10;
  const choose = key => {
    target.current=key;
    picker.current.multiple=multiple && key==null;
    picker.current.click();
  };
  const flags = pics.filter(p=>p.flag);
  return <div className={css.wrap}>
    <div className={css.grid}>
      {pics.map(({key,src,flag},i)=>{
        const content = <><img loading="lazy" src={src} alt={"Product photo "+(i+1)}/>
          {!i && <span className={css.cover}>Cover</span>}
          {flag && <span className={css.warn}><AlertTriangle size={14}/></span>}</>;
        return <div key={key} className={css.cell}>
          {select ? <button type="button" className={css.thumb} aria-pressed={current===i}
            title={flag || (local ? "Make cover" : "View photo "+(i+1))}
            aria-label={(local?"Make cover photo ":"Open photo ")+(i+1)} onClick={()=>select(i)}>{content}</button>
            : <div className={css.thumb}>{content}</div>}
          {change && <>
            <button type="button" className={css.cross} title={last?"Keep one photo. Add another first.":"Remove photo"}
              aria-label={"Remove photo "+(i+1)} disabled={disabled||last}
              onClick={()=>{setError(""); if(local) change("remove",key); else {setRemove(key); dialog.current.showModal();}}}>
              <X size={15} strokeWidth={2.6}/>
            </button>
            {canReplace && <button type="button" className={css.replace} title="Replace photo"
              aria-label={"Replace photo "+(i+1)} disabled={disabled} onClick={()=>choose(key)}>
              <RefreshCw size={13}/>
            </button>}
          </>}
        </div>;
      })}
      {change && <>
        <input type="file" hidden style={{display:"none"}} ref={picker} accept="image/jpeg,image/png,image/webp,.jfif"
          onChange={e=>{
            const files=Array.from(e.target.files); e.target.value="";
            if(!files.length) return;
            const key=target.current;
            if(key==null && files.length+pics.length>10) return setError("Choose up to "+(10-pics.length)+" more photos.");
            setError("");
            change(key==null?"add":"replace",key,multiple && key==null?files:files[0]);
          }}/>
        <button type="button" className={css.add} disabled={disabled||full||addDisabled||!ready}
          aria-label="Add photo" title={full?"10 photos maximum":hint||"Add photo"} onClick={()=>choose(null)}>
          <Plus size={21}/>{full?"Full":"Add"}<small>{pics.length}/10</small>
        </button>
      </>}
    </div>
    {change && !local && <dialog className={css.confirm} ref={dialog} onClose={()=>setRemove(null)}>
      <h3>{live?"Remove from Etsy?":"Remove photo?"}</h3>
      {position>=0 && <img alt="Photo to remove" src={pics[position].src}/>}
      <p>Photo {position+1} · {name}</p>
      <p>{live?"This removes the photo from Etsy immediately. This cannot be undone here.":"This saves immediately and clears any approval."}</p>
      <div><button type="button" onClick={()=>dialog.current.close()}>Cancel</button>
        <button type="button" disabled={disabled||last||position<0} onClick={()=>{
          dialog.current.close(); change("remove",remove);
        }}>{live?"Remove from Etsy":"Remove photo"}</button></div>
    </dialog>}
    {error && <small role="alert">{error}</small>}
    {last && change && pics.length===1 && <small>Add another photo before removing the last one.</small>}
    {flags.map(p=><small key={p.key} className={css.flag}>Photo {pics.indexOf(p)+1} · {p.flag}</small>)}
  </div>;
}

export default function PhotoActions({row, change, disabled, select, current}) {
  const can = change && !row.etsyId && ["draft","approved","failed"].includes(row.state);
  return <PhotoGrid name={row.d.name} current={current} select={select} disabled={disabled}
    pics={row.keys.map(key=>({key,src:"/api/photo?key="+encodeURIComponent(key)+"&thumb=1",
      flag: !row.photoOk && row.flagsByKey?.[key]?.join(" · ")}))}
    change={can ? (...args)=>change(row,...args) : null}/>;
}

export function FilePhotos({files,setFiles}) {
  const [urls,set] = useState([]);
  useEffect(()=>{
    const list=files.map(f=>URL.createObjectURL(f));
    set(list);
    return ()=>list.forEach(u=>URL.revokeObjectURL(u));
  },[files]);
  return <PhotoGrid local multiple current={0} pics={files.map((_,key)=>({key,src:urls[key]}))}
    select={i=>setFiles([files[i], ...files.filter((_,j)=>j!==i)])}
    change={(op,k,f)=>setFiles(op==="add"?[...files,...f]:op==="remove"?files.filter((_,j)=>j!==k):files.map((x,j)=>j===k?f:x))}/>;
}
