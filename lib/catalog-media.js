// Keep enclosed highlights, stones and lettering. Only white pixels continuous
// with the outside border are eligible for optional background removal.
export function clearBorder(data,n) {
  const queue=new Uint32Array(n*n);
  const seen=new Uint8Array(n*n);
  let end=0;
  function visit(i){
    const k=i*4;
    if (seen[i] || (data[k+3]!==0 && Math.min(data[k],data[k+1],data[k+2])<245)) return;
    seen[i]=1;
    data[k+3]=0;
    queue[end++]=i;
  }
  for(let i=0;i<n;i++){
    visit(i);visit(n*(n-1)+i);visit(i*n);visit(i*n+n-1);
  }
  for(let p=0;p<end;p++){
    const i=queue[p];
    if(i%n) visit(i-1);
    if(i%n<n-1) visit(i+1);
    if(i>=n) visit(i-n);
    if(i<n*(n-1)) visit(i+n);
  }
}

export function fit(ctx,source) {
  const w=source.videoWidth||source.width, h=source.videoHeight||source.height;
  const n=ctx.canvas.width, scale=n/Math.max(w,h);
  ctx.clearRect(0,0,n,n);
  ctx.imageSmoothingQuality="high";
  ctx.drawImage(source,(n-w*scale)/2,(n-h*scale)/2,w*scale,h*scale);
}

export function backdrop(ctx,style) {
  const n=ctx.canvas.height;
  const colors={pearl:["#eeecea","#ffffff","#e5e1de"],sand:["#f3e7d9","#fffaf3","#dfcdbb"],slate:["#161b25","#3f4856","#121721"]};
  const stops=colors[style];
  let fill="#fff";
  if(stops){
    fill=ctx.createLinearGradient(0,0,0,n);
    fill.addColorStop(0,stops[0]);fill.addColorStop(.65,stops[1]);fill.addColorStop(1,stops[2]);
  }
  ctx.fillStyle=fill;
  ctx.fillRect(0,0,n,n);
}

function waitFor(video,event,signal) {
  return new Promise((resolve,reject)=>{
    const end=e=>{
      clearTimeout(timer);
      video.removeEventListener(event,end);
      video.removeEventListener("error",end);
      signal.removeEventListener("abort",end);
      if(e?.type===event) resolve();
      else reject(Error("Cannot decode this video. Try H.264 MP4."));
    };
    const timer=setTimeout(end,15000);
    video.addEventListener(event,end);
    video.addEventListener("error",end);
    signal.addEventListener("abort",end);
  });
}

export async function openClip(file,signal) {
  const video=document.createElement("video"), url=URL.createObjectURL(file);
  video.muted=true; video.playsInline=true; video.preload="auto";
  function dispose(){
    video.removeAttribute("src");video.load();URL.revokeObjectURL(url);
  }
  try{
    const ready=waitFor(video,"loadeddata",signal);
    video.src=url;
    await ready;
    if(!Number.isFinite(video.duration)||video.duration<=0 || video.duration>60) throw Error("Choose a video up to 60 seconds long.");
    return {
      dispose,
      aspect:video.videoWidth/video.videoHeight,
      async draw(ctx,phase,settings){
        const t=video.duration*(settings.start+phase*(settings.end-settings.start))/100;
        if(Math.abs(video.currentTime-t)>0.0001){
          const seek=waitFor(video,"seeked",signal);
          video.currentTime=t;
          await seek;
        }
        fit(ctx,video);
      }
    };
  }catch(e){dispose();throw e;}
}
