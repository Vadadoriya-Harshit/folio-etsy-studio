import {ringFit} from "./ring-fit.js";
import {profileFromName} from "./jewellery-profile.js";

const G=24;
// Tiny silhouette of the product, used only to compare photos with each other.
export function signature(shape){
  const {mask,left,top,width,height}=shape;
  const stride=shape.stride||Math.round(mask.length/(shape.rows||1));
  const bits=new Uint8Array(G*G);
  for(let gy=0;gy<G;gy++)for(let gx=0;gx<G;gx++){
    let on=0,all=0;
    const x0=left+Math.floor(gx*width/G),x1=left+Math.max(Math.floor((gx+1)*width/G),Math.floor(gx*width/G)+1);
    const y0=top+Math.floor(gy*height/G),y1=top+Math.max(Math.floor((gy+1)*height/G),Math.floor(gy*height/G)+1);
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){on+=mask[y*stride+x];all++;}
    bits[gy*G+gx]=all&&on/all>.5?1:0;
  }
  return {bits,aspect:width/height};
}

export function similarity(a,b,flip=false){
  if(!a||!b||Math.abs(Math.log(a.aspect/b.aspect))>.3)return 0;
  let both=0,either=0;
  for(let y=0;y<G;y++)for(let x=0;x<G;x++){
    const p=a.bits[y*G+x],q=b.bits[y*G+(flip?G-1-x:x)];
    both+=p&q;either+=p|q;
  }
  return either?both/either:0;
}

const named=(f,re)=>re.test(f.file?.name||"");

// One decision for every number of photos. Returns what to build and what would help.
export function plan(frames,{fullTurn=false}={}){
  const n=frames.length;
  const notes=[],missing=[];
  if(!n)return null;
  if(fullTurn)return {mode:"hull",notes:["Using all "+n+" photos as a full turn."],missing:[]};
  const fit=ringFit(frames,true);
  const front0=frames.length===1?frames[0]:frames.filter(f=>!/(back|rear|side|profile)/i.test(f.file?.name||""))[0]||frames[0];
  const hoop=frames.find(f=>f.hoop);
  // A busy background, a "product" that fills the frame, or one that is a solid rectangle means the cut-out is wrong.
  const weak=!hoop && !fit && (!front0?.outline || front0.quality?.level==="poor" || front0.quality?.facts?.busy || front0.outline.coverage>.62 || (front0.outline.fill>.78 && front0.outline.coverage>.4) || front0.outline.fill>.92);
  const mode=fit?"cluster":hoop?"profile":weak?"showcase":"jewellery";
  const usable=frames.filter(f=>f.outline);
  const front=fit?frames[fit.front.index]:hoop||
    usable.find(f=>named(f,/(front|main|hero|cover)/i)) ||
    usable.filter(f=>!named(f,/(back|rear|side|profile)/i)).sort((a,b)=>b.outline.coverage-a.outline.coverage)[0] || frames[0];
  let rear=0;
  if(mode==="jewellery"){
    const hinted=frames.find(f=>f!==front && named(f,/(?:^|[^a-z])(back|rear)(?:[^a-z]|$)/i));
    if(hinted)rear=hinted.id;
    else{
      let best=null;
      for(const f of frames){
        if(f===front||!f.sig||!front.sig||named(f,/(side|profile|top)/i))continue;
        const mirrored=similarity(front.sig,f.sig,true),same=similarity(front.sig,f.sig,false);
        if(same>.93 && same>=mirrored)notes.push("Photo "+(frames.indexOf(f)+1)+" looks like the same view as the front photo. It is not used.");
        else if(mirrored>.78 && (!best||mirrored>best.score))best={f,score:mirrored};
      }
      if(best){rear=best.f.id;notes.push("Photo "+(frames.indexOf(best.f)+1)+" matches the back of the front photo, so it is used as the reverse.");}
    }
  }
  if(mode==="showcase")notes.push("The 3D shape could not be fitted reliably to this photo, so the video uses the Showcase look: your real photo with a gentle tilt, a sweep of light and glints.");
  if(mode==="profile")notes.push("Band built from the finger opening. Setting depth is estimated.");
  if(mode==="cluster")notes.push("Ring fitted to the face photo. Band and reverse are estimated"+(fit.side?" from your side photo.":"."));
  if(mode==="jewellery"){
    if(!rear)missing.push(n===1?"Add a back photo to replace the plain-metal reverse.":"None of the extra photos could be matched as the back. Pick the back photo by hand, or retake it level with the front.");
    const kind=front.outline?.category||profileFromName(front.file?.name||"");
    if(kind==="ring")missing.push("Add a photo through the band, or a side view, for a real hoop.");
  }
  if(n<8)missing.push("Add "+(8-n)+" more photos around the piece, at even angles, for a full 3D turn.");
  return {mode,face:front.id,rear,notes,missing};
}
