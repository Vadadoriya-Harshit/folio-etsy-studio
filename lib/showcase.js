// "Showcase": the seller's real photo with a gentle tilt, a sweep of light and glints on the stones.
// No geometry is invented, so it works for any photo, including worn, cropped or cluttered ones.

// Bright points that stand out from their surroundings (stone facets, polished edges).
// A white background gives none, because nothing there is brighter than its neighbours.
export function findGlints(data,w,h,limit=14){
  const luma=new Float32Array(w*h);
  for(let i=0;i<w*h;i++)luma[i]=.299*data[4*i]+.587*data[4*i+1]+.114*data[4*i+2];
  const sum=new Float64Array((w+1)*(h+1));
  for(let y=0;y<h;y++){
    let row=0;
    for(let x=0;x<w;x++){row+=luma[y*w+x];sum[(y+1)*(w+1)+x+1]=sum[y*(w+1)+x+1]+row;}
  }
  const r=Math.max(4,Math.round(w/22));
  const mean=(x,y)=>{
    const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1),y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);
    return (sum[y1*(w+1)+x1]-sum[y0*(w+1)+x1]-sum[y1*(w+1)+x0]+sum[y0*(w+1)+x0])/((x1-x0)*(y1-y0));
  };
  const found=[];
  for(let y=4;y<h-4;y++)for(let x=4;x<w-4;x++){
    const v=luma[y*w+x];
    if(v<205)continue;
    const lift=v-mean(x,y);
    if(lift<32)continue;
    let top=true;
    for(let dy=-2;dy<=2&&top;dy++)for(let dx=-2;dx<=2;dx++)if(luma[(y+dy)*w+x+dx]>v){top=false;break;}
    // A glint is brighter than the pixels all around it. A white background beside a dark edge is not.
    for(const [dx,dy] of [[4,0],[-4,0],[0,4],[0,-4],[3,3],[-3,3],[3,-3],[-3,-3]]){
      const xx=x+dx,yy=y+dy;
      if(xx<0||yy<0||xx>=w||yy>=h||v-luma[yy*w+xx]<22){top=false;break;}
    }
    if(top)found.push({x:x/w,y:y/h,score:lift});
  }
  found.sort((a,b)=>b.score-a.score);
  const keep=[];
  for(const g of found){
    if(keep.every(k=>Math.hypot(k.x-g.x,(k.y-g.y)*h/w)>.06))keep.push(g);
    if(keep.length>=limit)break;
  }
  return keep.map((g,i)=>({...g,phase:(i*.37)%1}));
}

// Where a point of the photo lands when the card is turned by `yaw` radians.
export function project(u,v,rect,yaw,zoom){
  const depth=2.4*rect.w,lateral=u*rect.w*Math.cos(yaw),away=depth+u*rect.w*Math.sin(yaw);
  const scale=depth/away*zoom;
  return {x:rect.cx+lateral*scale,y:rect.cy+v*rect.h*scale,scale};
}

const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);

export async function openShowcase(frames,settings,signal){
  const frame=frames.find(f=>f.id===settings.face)||frames[0];
  const bitmap=await createImageBitmap(frame.file);
  signal?.throwIfAborted();
  const probe=document.createElement("canvas");
  probe.width=200;probe.height=Math.max(1,Math.round(200*bitmap.height/bitmap.width));
  const pctx=probe.getContext("2d",{willReadFrequently:true});
  pctx.drawImage(bitmap,0,0,probe.width,probe.height);
  const glints=findGlints(pctx.getImageData(0,0,probe.width,probe.height).data,probe.width,probe.height);
  const aspect=bitmap.width/bitmap.height;
  return {
    aspect,
    dispose(){bitmap.close();},
    draw(ctx,t,options){
      const {width,height}=ctx.canvas,cycle=t*2*Math.PI;
      const fitScale=Math.min(width*.86/bitmap.width,height*.86/bitmap.height);
      const rect={w:bitmap.width*fitScale,h:bitmap.height*fitScale,cx:width/2,cy:height/2};
      const strength=options.cinematic?options.travel/100:.6;
      const yaw=Math.sin(cycle)*.3*Math.max(.35,strength);
      const zoom=1+.05*strength*(1-Math.cos(cycle))/2;
      rect.cy+=Math.sin(cycle*2)*height*.008*strength;
      const strips=Math.max(48,Math.round(rect.w/10));
      ctx.save();
      ctx.shadowColor="rgba(0,0,0,.22)";ctx.shadowBlur=width*.03;ctx.shadowOffsetY=width*.012;
      const a=project(-.5,-.5,rect,yaw,zoom),b=project(.5,-.5,rect,yaw,zoom),c=project(.5,.5,rect,yaw,zoom),d=project(-.5,.5,rect,yaw,zoom);
      ctx.fillStyle="#fff";
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.closePath();ctx.fill();
      ctx.restore();
      for(let i=0;i<strips;i++){
        const u0=i/strips-.5,u1=(i+1)/strips-.5;
        const p0=project(u0,-.5,rect,yaw,zoom),p1=project(u1,-.5,rect,yaw,zoom);
        const hh=rect.h*p0.scale;
        ctx.drawImage(bitmap,i*bitmap.width/strips,0,bitmap.width/strips,bitmap.height,p0.x,p0.y,Math.max(1,p1.x-p0.x)+.6,hh);
      }
      ctx.save();
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.closePath();ctx.clip();
      // One soft band of light crosses the piece per loop.
      const sweep=smooth((t-.12)/.76);
      if(sweep>0&&sweep<1){
        const centre=(-.35+1.7*sweep)*rect.w+(rect.cx-rect.w/2),span=rect.w*.22,slope=rect.h*.35;
        const g=ctx.createLinearGradient(centre-span,rect.cy-slope,centre+span,rect.cy+slope);
        const fade=Math.sin(Math.PI*sweep);
        g.addColorStop(0,"rgba(255,255,255,0)");g.addColorStop(.5,`rgba(255,255,255,${.55*fade})`);g.addColorStop(1,"rgba(255,255,255,0)");
        ctx.globalCompositeOperation="soft-light";ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
        ctx.globalCompositeOperation="lighter";ctx.globalAlpha=.18;ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
      }
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation="lighter";
      for(const g of glints){
        const life=Math.max(0,Math.sin(2*Math.PI*(t*2+g.phase)))**8;
        if(life<.03)continue;
        const p=project(g.x-.5,g.y-.5,rect,yaw,zoom),r=width*.034*life*(.6+g.score*.004>1?1:.6+g.score*.004)+width*.006;
        const glow=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
        glow.addColorStop(0,`rgba(255,255,255,${.9*life})`);glow.addColorStop(1,"rgba(255,255,255,0)");
        ctx.fillStyle=glow;ctx.fillRect(p.x-r,p.y-r,2*r,2*r);
        ctx.strokeStyle=`rgba(255,255,255,${.85*life})`;ctx.lineWidth=Math.max(1,width*.0016);
        ctx.beginPath();ctx.moveTo(p.x-r*1.5,p.y);ctx.lineTo(p.x+r*1.5,p.y);ctx.moveTo(p.x,p.y-r*1.5);ctx.lineTo(p.x,p.y+r*1.5);ctx.stroke();
      }
      ctx.restore();
    }
  };
}
