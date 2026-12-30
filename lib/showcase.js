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


// How much light each part of the photo can catch: the piece itself, weighted by how bright it already is.
// A plain background gets none; polished metal and stones, which are already bright, get most.
export function lightMask(data,w,h){
  const luma=i=>.299*data[4*i]+.587*data[4*i+1]+.114*data[4*i+2];
  // background estimate: the median colour of the outer rows and columns
  const edge=[];
  for(let x=0;x<w;x++){edge.push(x,(h-1)*w+x);}
  for(let y=0;y<h;y++){edge.push(y*w,y*w+w-1);}
  const med=c=>{const v=edge.map(i=>data[4*i+c]).sort((a,b)=>a-b);return v[v.length>>1];};
  const bg=[med(0),med(1),med(2)];
  let spread=0;
  for(const i of edge)spread+=Math.hypot(data[4*i]-bg[0],data[4*i+1]-bg[1],data[4*i+2]-bg[2]);
  spread/=edge.length;
  // a plain backdrop has colours close to the median; a photographed scene does not
  const plain=spread<22;
  const out=new Uint8ClampedArray(w*h*4);
  const ease=(x,a,b)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
  // In a photographed scene a wall and a stone can be equally bright, so light goes where the picture has
  // colour or fine detail (metal, stones, facets) and mostly skips smooth surfaces.
  const lum=new Float32Array(w*h);
  for(let i=0;i<w*h;i++)lum[i]=luma(i);
  const detail=i=>{
    const x=i%w,y=(i/w)|0;let sum=0,n=0;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      const xx=x+dx,yy=y+dy;
      if(xx<0||yy<0||xx>=w||yy>=h)continue;
      sum+=lum[yy*w+xx];n++;
    }
    return Math.abs(lum[i]-sum/n);
  };
  for(let i=0;i<w*h;i++){
    const r=data[4*i],g=data[4*i+1],b=data[4*i+2];
    let weight;
    if(plain){
      const d=Math.hypot(r-bg[0],g-bg[1],b-bg[2]);
      weight=ease(d,16,55)*(.2+.8*ease(lum[i],95,235));
    }else{
      const hi=Math.max(r,g,b),lo=Math.min(r,g,b),sat=hi?(hi-lo)/hi:0;
      weight=(.06+.94*Math.max(ease(sat,.14,.42),ease(detail(i),4,22)))*(.35+.65*ease(lum[i],70,225));
    }
    out[4*i]=out[4*i+1]=out[4*i+2]=255;
    out[4*i+3]=Math.round(255*weight);
  }
  return {data:out,plain};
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
  // light layer in photo space: a mask that says where light may land, and a canvas to paint the sweep on
  const lw=Math.min(512,bitmap.width),lh=Math.max(1,Math.round(lw*bitmap.height/bitmap.width));
  const mw=160,mh=Math.max(1,Math.round(mw*bitmap.height/bitmap.width));
  const small=document.createElement("canvas");small.width=mw;small.height=mh;
  const sctx=small.getContext("2d",{willReadFrequently:true});
  sctx.drawImage(bitmap,0,0,mw,mh);
  const mk=lightMask(sctx.getImageData(0,0,mw,mh).data,mw,mh);
  sctx.putImageData(new ImageData(mk.data,mw,mh),0,0);
  const maskLayer=document.createElement("canvas");maskLayer.width=lw;maskLayer.height=lh;
  const mctx=maskLayer.getContext("2d");mctx.imageSmoothingQuality="high";mctx.drawImage(small,0,0,lw,lh);
  const light=document.createElement("canvas");light.width=lw;light.height=lh;
  const lctx=light.getContext("2d");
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
      // One soft band of light crosses the piece per loop, with a thin streak behind it. It lands on the piece,
      // and most strongly on what is already bright, so the backdrop does not wash out.
      const sweep=smooth((t-.12)/.76);
      if(sweep>0&&sweep<1){
        const fade=Math.sin(Math.PI*sweep),centre=(-.3+1.6*sweep)*lw,span=lw*.2;
        lctx.globalCompositeOperation="source-over";
        lctx.clearRect(0,0,lw,lh);
        const band=(at,half,alpha)=>{
          const g=lctx.createLinearGradient(at-half,lh*.35*-1,at+half,lh*1.35);
          g.addColorStop(0,"rgba(255,255,255,0)");g.addColorStop(.5,`rgba(255,255,255,${alpha*fade})`);g.addColorStop(1,"rgba(255,255,255,0)");
          lctx.fillStyle=g;lctx.fillRect(0,0,lw,lh);
        };
        band(centre,span,.9);
        band(centre-span*1.5,span*.25,.5);
        lctx.globalCompositeOperation="destination-in";
        lctx.drawImage(maskLayer,0,0);
        ctx.save();
        ctx.globalCompositeOperation="lighter";
        ctx.globalAlpha=.45;
        for(let i=0;i<strips;i++){
          const u0=i/strips-.5,u1=(i+1)/strips-.5;
          const p0=project(u0,-.5,rect,yaw,zoom),p1=project(u1,-.5,rect,yaw,zoom);
          ctx.drawImage(light,i*lw/strips,0,lw/strips,lh,p0.x,p0.y,p1.x-p0.x,rect.h*p0.scale);
        }
        ctx.restore();
      }
      ctx.save();
      ctx.globalCompositeOperation="lighter";
      for(const g of glints){
        const life=Math.max(0,Math.sin(2*Math.PI*(t*2+g.phase)))**8;
        if(life<.03)continue;
        const p=project(g.x-.5,g.y-.5,rect,yaw,zoom),big=Math.min(1,.6+g.score*.004);
        const r=width*.034*life*big+width*.006,turn=(t*.6+g.phase)*Math.PI/2;
        const glow=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
        glow.addColorStop(0,`rgba(255,255,255,${.9*life})`);glow.addColorStop(.35,`rgba(255,250,235,${.25*life})`);glow.addColorStop(1,"rgba(255,255,255,0)");
        ctx.fillStyle=glow;ctx.fillRect(p.x-r,p.y-r,2*r,2*r);
        // a thin 4-point star that turns a little, with a faint colour fringe like light split by a facet
        ctx.lineCap="round";
        for(const [tint,shift] of [["rgba(255,140,170,","-"],["rgba(140,200,255,","+"],["rgba(255,255,255,",""]]){
          const off=shift==="-"?-1:shift==="+"?1:0,a=.7*life*(shift?.45:1);
          ctx.strokeStyle=tint+a+")";ctx.lineWidth=Math.max(1,width*(shift?.0011:.0016));
          ctx.beginPath();
          for(let k=0;k<4;k++){
            const ang=turn+k*Math.PI/2,len=r*(k%2?1.15:1.7);
            ctx.moveTo(p.x+off*r*.04,p.y);ctx.lineTo(p.x+Math.cos(ang)*len+off*r*.06,p.y+Math.sin(ang)*len);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  };
}
