import { Zip, ZipPassThrough } from "fflate";
import { collect } from "./folders.js";
import { flagsOfText, sitesOf } from "./photocheck.js";
import { scan } from "./safety.js";

export const isPhoto = path => /\.(jpe?g|jfif|webp|png)$/i.test(path);
export const mime = path => /\.png$/i.test(path) ? "image/png" : /\.webp$/i.test(path) ? "image/webp" : "image/jpeg";
export const issues = row => [...row.flags, ...(row.marks || []).map(m=>"Possible "+m)];
export async function readBatch(input) {
  const entries = await collect(input,{archiveOnly:true});
  const seen = new Set();
  let total = 0;
  if (!entries.length || entries.length>5000) throw Error("Choose 1–5,000 files.");
  return entries.map(({file,path}) => {
    if (!file || /[\\:\x00-\x1f]/.test(path) || path.split("/").some(p=>p==="."||p===".."||/[. ]$/.test(p)) ||
        path.startsWith("/") || path.includes("//") || new TextEncoder().encode(path).length>65535)
      throw Error("Unsupported folder path. Check the file names.");
    const key=path.normalize().toLowerCase();
    if(seen.has(key)) throw Error("Duplicate path. Rename one copy first.");
    seen.add(key);
    total+=file.size;
    if(total>512*1048576) throw Error("Split folders larger than 512 MB.");
    return {file, path, original:file, photo:isPhoto(path) && !path.split("/").some(p=>p.startsWith(".")||p==="__MACOSX"), flags:[]};
  });
}

export async function inspect(row) {
  const {file,path}=row;
  const flags=[];
  if (!file.size || file.size>25*1048576) return {...row,flags:["Empty or over 25 MB · unchanged"],blocked:true};
  const head=new TextDecoder("latin1").decode(await file.slice(0,524288).arrayBuffer());
  flags.push(...flagsOfText(head));
  const sites=sitesOf(head);
  if(sites.length) flags.push("References · "+sites.slice(0,3).join(", "));
  if(/copyright|© |dc:creator|photoshop:credit|xmpRights|c2pa|iptc:credit/i.test(head)) flags.push("Credit or provenance marker");
  if(/watermark|stockphoto|shutterstock|Getty Images/i.test(head+" "+path)) flags.push("Watermark or stock reference");
  if(scan({title:path.replaceAll("_"," ")}).some(t=>t.includes("brand or trademark"))) flags.push("Brand name in file path");
  const metadata=/Exif\x00\x00|eXIf|xmpmeta|EXIF|iTXt|tEXt|IPTC/.test(head);
  const animated=/acTL|ANIM/.test(head) && mime(path)!=="image/jpeg";
  if(animated) flags.push("Possible animation · unchanged");
  try {
    const bitmap=await createImageBitmap(file);
    const {width,height}=bitmap;
    bitmap.close();
    if(width*height>16000000) flags.push("Over 16 MP · unchanged");
    return {...row,flags,metadata,width,height,blocked:animated||width*height>16000000};
  } catch { return {...row,flags:[...flags,"Unreadable image · unchanged"],blocked:true}; }
}

// Feather the edge-connected pale backdrop. Never paint through an enclosed stone.
export function tint(data,w,h,color) {
  const queue=new Uint32Array(w*h), seen=new Uint8Array(w*h);
  let end=0;
  function visit(i) {
    if(seen[i]) return;
    seen[i]=1;
    const k=i*4, lo=Math.min(data[k],data[k+1],data[k+2]), hi=Math.max(data[k],data[k+1],data[k+2]);
    if(data[k+3]>0 && (lo<222 || hi-lo>22)) return;
    queue[end++]=i;
    const mix=1-data[k+3]/255*(1-Math.min(1,Math.max(0,(lo-222)/23)));
    for(let j=0;j<3;j++) data[k+j]=Math.round(data[k+j]*(1-mix)+color[j]*mix);
    data[k+3]=255;
  }
  for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x);}
  for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1);}
  for(let i=0;i<end;i++){
    const p=queue[i];
    if(p%w) visit(p-1);
    if(p%w<w-1) visit(p+1);
    if(p>=w) visit(p-w);
    if(p+w<w*h) visit(p+w);
  }
  return end;
}

export async function renderPhoto(row,color,preview=false) {
  if(row.blocked || (!preview && issues(row).length)) throw Error("Replace flagged images with an original first.");
  const bmp=await createImageBitmap(row.file);
  const c=document.createElement("canvas");
  const ratio=preview?Math.min(1,960/Math.max(bmp.width,bmp.height)):1;
  c.width=Math.max(1,Math.round(bmp.width*ratio));
  c.height=Math.max(1,Math.round(bmp.height*ratio));
  const ctx=c.getContext("2d");
  try { ctx.drawImage(bmp,0,0,c.width,c.height); } finally { bmp.close(); }
  if(color){
    const pixels=ctx.getImageData(0,0,c.width,c.height);
    if(!tint(pixels.data,c.width,c.height,color)) throw Error("No light edge detected");
    ctx.putImageData(pixels,0,0);
  }
  const type=preview?"image/jpeg":mime(row.path);
  const result=await new Promise(resolve=>c.toBlob(resolve,type,preview ? .8 : .95));
  c.width=c.height=1;
  if(result?.type!==type) throw Error("Unsupported export format");
  return result;
}

export async function archive(rows,progress) {
  const chunks=[];
  let failure;
  const zip=new Zip((err,chunk)=>{if(err) failure=err;else chunks.push(chunk);});
  for(const [i,row] of rows.entries()){
    const entry=new ZipPassThrough(row.path);
    zip.add(entry);
    const file=row.edited||row.file;
    for(let start=0;start<file.size;start+=1048576)
      entry.push(new Uint8Array(await file.slice(start,start+1048576).arrayBuffer()),false);
    entry.push(new Uint8Array(),true);
    if(failure) throw failure;
    progress(i+1);
  }
  zip.end();
  if(failure) throw failure;
  return new Blob(chunks,{type:"application/zip"});
}

// Group by the entire parent path. The empty key is distinct from a folder named Root.
export function reviewFolders(photos, matches = photos) {
  const byPath = new Map();
  const included = new Set(matches.map(row => row.path));
  const sort = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
  for (const row of photos) {
    const path = row.path.split("/").slice(0,-1).join("/");
    if (!byPath.has(path)) {
      const parts = path.split("/");
      const name = parts.pop() || "Top-level photos";
      byPath.set(path, { path, name, parent: parts.join(" / "), total:0, flagged:0, items:[] });
    }
    const folder = byPath.get(path);
    folder.total++;
    if (issues(row).length) folder.flagged++;
    if (included.has(row.path)) folder.items.push(row);
  }
  const folders = [...byPath.values()].filter(f => f.items.length);
  for (const folder of folders) folder.items.sort((a,b) => sort.compare(a.path,b.path));
  return folders.sort((a,b) => sort.compare(a.path,b.path));
}

// Stable folder order, even when ZIP entries are interleaved. Completed empty
// mark arrays count as results and must not consume quota a second time.
export function visualPlan(photos) {
  const folders = reviewFolders(photos);
  const jobs = [];
  let checked=0, flagged=0, skipped=0;
  folders.forEach((folder,i) => folder.items.forEach((row,j) => {
    if (row.blocked) skipped++;
    else if (Array.isArray(row.marks)) {
      checked++;
      if (row.marks.length) flagged++;
    } else jobs.push({row, folder:folder.path, number:i+1, folders:folders.length,
      position:j+1, size:folder.total});
  }));
  return {jobs,checked,flagged,skipped,total:checked+jobs.length};
}

export async function scanPhotos(plan,{stopped,begin,check,commit}) {
  for (const job of plan.jobs) {
    if (stopped()) return "paused";
    begin(job);
    const marks=await check(job.row);
    if (!Array.isArray(marks)) throw Error("No visual result received. Retry this photo.");
    commit(job.row,marks);
  }
  return "complete";
}
