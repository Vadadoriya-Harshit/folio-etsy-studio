"use client";
import { useEffect, useRef, useState } from "react";
import { X, RefreshCw, ExternalLink } from "lucide-react";
import s from "./gemini-quota.module.css";

const clock=ms=>new Date(ms).toLocaleString("en-IN",{timeZone:"Asia/Kolkata", day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})+" IST";
function countdown(ms){
  const n=Math.max(0,Math.ceil(ms/1000));
  return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,"0")).join(":");
}
function Model({row,day,account}){
  const key="folio.rpd."+account+"."+row.model;
  const [limit,setLimit]=useState(()=>{try{return localStorage.getItem(key)||"";}catch{return "";}});
  const [base,setBase]=useState(()=>{try{return JSON.parse(localStorage.getItem(key+".base")||"null");}catch{return null;}});
  const [used,change]=useState("");
  const cap=row.limit||Number(limit);
  const synced=base?.day===day && base.success<=row.success;
  const total=row.success+(synced?base.used-base.success:0);
  const remaining=row.exhausted?0:cap?Math.max(0,cap-total):null;
  function sync(){
    const value={day,success:row.success,used:Number(used)};
    setBase(value);change("");
    try{localStorage.setItem(key+".base",JSON.stringify(value));}catch{}
  }
  return <article>
    <div className={s.line}><strong>{row.model}</strong><b>{remaining==null?"Limit needed":row.exhausted?"Daily limit reached":remaining.toLocaleString()+" left · estimate"}</b></div>
    {!!cap&&<progress value={row.exhausted?cap:Math.min(cap,total)} max={cap} aria-label="Estimated daily usage"/>}
    <small>{row.success} successful Veyra calls · {row.limited} rate limits · {row.attempts} responses</small>
    <div className={s.inputs}>
      <label>Daily limit<input type="number" min="1" placeholder="RPD" disabled={!!row.limit} value={row.limit||limit} onChange={e=>{
        const v=e.target.value;
        if(v&&!/^[1-9]\d{0,9}$/.test(v))return;
        setLimit(v);try{localStorage.setItem(key,v);}catch{}
      }}/></label>
      <label>Used today in AI Studio<input type="number" min="0" placeholder={synced?String(total):"Optional"} value={used} onChange={e=>change(e.target.value)}/></label>
      <button disabled={!cap||!/^\d+$/.test(used)||Number(used)>cap} onClick={sync}>Sync count</button>
    </div>
    <small>{synced?"Based on your saved count plus new Veyra calls.":"Only successful Veyra calls recorded since tracking began are counted."}</small>
  </article>;
}

export default function GeminiQuota({api,preview,account}) {
  const ref=useRef(null);
  const [open,show]=useState(false),[data,set]=useState(null),[error,fail]=useState("");
  const [now,tick]=useState(0),[version,refresh]=useState(0),[busy,load]=useState(false);
  useEffect(()=>{
    const dialog=ref.current;
    function shortcut(e){
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==="g"){
        e.preventDefault();e.stopImmediatePropagation();
        if(!dialog.open){dialog.showModal();show(true);}
      }else if(dialog.open&&e.key==="Escape"){
        e.preventDefault();e.stopImmediatePropagation();dialog.close();
      }
    }
    window.addEventListener("keydown",shortcut,true);
    return ()=>window.removeEventListener("keydown",shortcut,true);
  },[]);
  useEffect(()=>{
    if(!open||preview)return;
    const ctl=new AbortController();
    let timer,offset=0;
    async function update(){
      load(true);
      try{
        const result=await api("gemini-quota",{},null,ctl.signal);
        if(ctl.signal.aborted)return;
        offset=result.now-Date.now();tick(result.now);set(result);fail("");
      }catch(e){
        if(!ctl.signal.aborted){set(null);fail(e.status===429?"Refresh in a minute.":"Could not load usage. Please refresh.");}
      }finally{
        if(!ctl.signal.aborted){load(false);timer=setTimeout(update,15000);}
      }
    }
    update();
    const clockTimer=setInterval(()=>tick(Date.now()+offset),1000);
    return ()=>{ctl.abort();clearTimeout(timer);clearInterval(clockTimer);};
  },[open,preview,version]);
  const paused=data?.until>now;
  return <dialog ref={ref} className={s.dialog} aria-labelledby="quota-heading" onClose={()=>{show(false);set(null);fail("");}}>
    <div className={s.line}>
      <h2 id="quota-heading">Gemini quota</h2>
      <button aria-label="Close Gemini quota" onClick={()=>ref.current.close()}><X size={18}/></button>
    </div>
    {preview?<p>Quota is available in your signed-in studio.</p>:error?<p role="alert">{error}</p>:!data||now>=data.reset?<p>Updating usage…</p>:!data.configured?<p>Gemini is not configured.</p>:<>
      <section className={s.hero}>
        <div><small>Daily requests reset in</small><strong>{countdown(data.reset-now)}</strong></div>
        <div>{clock(data.reset)}<small>Midnight Pacific time</small></div>
      </section>
      <p>{paused?(data.daily?"Daily limit reported":"Temporary rate limit")+" · Veyra queue rechecks in "+countdown(data.until-now):"No active pause on the Veyra writing queue."}</p>
      {data.admin?<>{data.models.map(row=><Model row={row} day={data.day} account={account} key={row.model+data.day}/>)}
        <small>Enter the project’s daily request limit and current usage from AI Studio for each model. Estimates can miss other apps and earlier calls. Minute and token limits apply separately. Counts you enter stay in this browser.</small>
        <a href="https://aistudio.google.com/rate-limit" target="_blank" rel="noopener noreferrer">Check Google AI Studio <ExternalLink size={14}/></a>
      </>:<small>Project-wide usage is visible to the studio admin.</small>}
    </>}
    {!preview&&<div className={s.line}><small>Ctrl + G · Auto-refresh 15s</small><button disabled={busy} onClick={()=>refresh(v=>v+1)}><RefreshCw size={14}/> Refresh</button></div>}
  </dialog>;
}
