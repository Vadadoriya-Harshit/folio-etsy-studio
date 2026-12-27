import {track} from "./orbit.js";
import { backdrop, clearBorder, fit, openClip } from "./catalog-media.js";

export function position(mode,count,t){
  if(mode==="sweep") return Math.round((1-Math.cos(t*2*Math.PI))*.5*(count-1));
  return Math.min(count-1,Math.floor(count*t));
}

// Preview and export run the same timeline. Never synthesize a missing angle.
export function createPainter(canvas,frames,mode,settings) {
  const ctx=canvas.getContext("2d"), n=canvas.width;
  const layer=document.createElement("canvas");
  layer.width=layer.height=n;
  const pixels=layer.getContext("2d",{willReadFrequently:settings.clean});
  const controller=new AbortController();
  const file=frames[0].file;
  let active=-1, source, closed=false;
  const ready=(async()=>{
    if(mode==="hull" || mode==="cluster" || mode==="jewellery"){
      const {openPhotos}=await import("./catalog-model");
      if(!closed) source=await openPhotos(frames,{...settings,cluster:mode==="cluster",jewellery:mode==="jewellery"},controller.signal);
    } else if(mode==="model") {
      const {openProduct}=await import("./catalog-model");
      if(!closed) source=await openProduct(file);
    } else if(mode==="clip") source=await openClip(file,controller.signal);
    if(closed) source?.dispose();
  })();
  let lastRequest=0;
  async function paint(t){
    const request=++lastRequest;
    await ready;
    if(closed || request!==lastRequest) return;
    const at=position(mode,frames.length,t);
    const fresh=source || active!==at;
    if(source) {
      pixels.clearRect(0,0,n,n);
      await source.draw(pixels,t,settings);
    } else if(active!==at) {
      const bitmap=await createImageBitmap(frames[at].file);
      try{
        if(closed || request!==lastRequest) return;
        fit(pixels,bitmap);
        active=at;
      }finally{bitmap.close();}
    }
    if(closed || request!==lastRequest) return;
    if(fresh && settings.clean && mode!=="jewellery" && mode!=="cluster" && mode!=="model" && mode!=="hull"){
      const image=pixels.getImageData(0,0,n,n);
      clearBorder(image.data,n);
      pixels.putImageData(image,0,0);
    }
    backdrop(ctx,settings.style);
    const motion=track(t,settings);
    const flat=mode==="detail" || mode==="clip";
    const zoom=settings.zoom/100*(flat?motion.zoom:1);
    ctx.save();
    ctx.translate(n*(.5+settings.x/100),n*(.5+settings.y/100+(flat?motion.focus*.5:0)));
    ctx.scale(zoom,zoom);
    ctx.drawImage(layer,-n/2,-n/2);
    ctx.restore();
    return at;
  }
  // Multiple outstanding seeks on the same HTML video would resolve to the last time.
  let queue=Promise.resolve();
  return {
    paint(t){
      if(mode!=="clip") return paint(t);
      queue=queue.then(()=>paint(t));
      return queue;
    },
    dispose(){closed=true;controller.abort();source?.dispose();}
  };
}
