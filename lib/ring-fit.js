// Estimate proportions, never units or material identity. The face view has a
// tall coloured table and two shoulders. A profile has a thin strip above a hoop.
function range(values,fraction) {
  values.sort((a,b)=>a-b);
  return [values[Math.floor(values.length*fraction)],values[Math.floor((values.length-1)*(1-fraction))]];
}
export function inspectRing(data,w,h) {
  const xs=[],ys=[],gold=[],lower=[],rgb=[[],[],[]];
  let skin=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4;
    if(data[i+3]<150) continue;
    const r=data[i],g=data[i+1],b=data[i+2];
    if(r-g>34 && g-b>13)skin++;
    if(r>b+36 && r>=g && g>b+9 && r-g<50 && r>100) {
      if(y>h*.45 && y<h*.56)gold.push(x);
      if(y>h*.54 && y<h*.70)lower.push(x);
    }
    if(Math.max(g,b)-r>32 && Math.min(g,b)>r-18 && Math.max(g,b)>71){
      xs.push(x);ys.push(y);
      rgb[0].push(r);rgb[1].push(g);rgb[2].push(b);
    }
  }
  if(xs.length<w*h*.002 || skin>w*h*.25)return null;
  const [left,right]=range(xs,.005),[top,bottom]=range(ys,.005);
  const width=right-left+1,height=bottom-top+1;
  const fill=xs.length/(width*height);
  const color=rgb.map(channel=>range(channel,.5)[0]);
  const cx=(left+right)/2,cy=(top+bottom)/2;
  if(width>height*1.65 && lower.length>100){
    const histogram=new Uint16Array(w);
    lower.forEach(x=>histogram[x]++);
    const [a,b]=range(lower.filter(x=>histogram[x]>h*.03),.005);
    if(b-a>width*1.25 && cy<h*.55) {
      // Median visible shank thickness on the two outer edges.
      const widths=[];
      for(let y=Math.round(h*.54);y<h*.7;y++){
        for(const start of [a,b-Math.round((b-a)*.1)]){
          let hits=0;
          for(let x=Math.max(0,start-5);x<Math.min(w,start+Math.round((b-a)*.14));x++){
            const i=4*(y*w+x);
            if(data[i]>data[i+2]+16 && data[i+1]>data[i+2]+4) hits++;
          }
          if(hits>2) widths.push(hits);
        }
      }
      return {kind:"side", ratio:width/(b-a),band:widths.length?range(widths,.45)[0]/(b-a):.09};
    }
  }
  if(height<width*1.12 || height>width*2.3 || fill<.57 || gold.length<80 || Math.abs(cx/w-.5)>.25)return null;
  const [a,b]=range(gold,.01);
  const span=b-a;
  if(span<width*1.85 || span>width*5)return null;
  return {kind:"front",color,x:cx/w,y:cy/h,w:width/w,h:height/h,
    aspect:height/width,ratio:width/span,score:fill-1.7*Math.abs(cx-(a+b)/2)/span};
}

export function ringFit(frames,allowEstimate=false){
  const views=frames.map((frame,index)=>({...frame.measurement,index}));
  const front=views.filter(v=>v.kind==="front").sort((a,b)=>b.score-a.score)[0];
  const side=views.find(v=>v.kind==="side");
  if(!front || front.score<.6)return null;
  // A centred face can size the setting, but cannot measure a hidden band.
  if(!side && (!allowEstimate || front.score<.8))return null;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const length=clamp(side ? front.aspect*front.ratio*.72+side.ratio*.28 : front.aspect*front.ratio,.41,.71);
  return {front,side,length:2.2*length,width:2.2*length/front.aspect,
    shank:side ? clamp(side.band,.073,.108) : .09};
}

// A three-quarter shot can hide one shoulder. Estimate the hoop only when
// a continuous, narrow band extends far enough beyond the setting.
export function settingFit(shape,w,h,guide){
  if(!guide?.settingBox || guide.category!=="ring")return null;
  const [l,t,r,b]=guide.settingBox.map((n,i)=>Math.round(n*(i%2?h:w)/1000));
  const {left,right,width,height,mask}=shape;
  const angled=l-left<width*.05 || right-r<width*.05;
  if(l<left-width*.07 || r>right+1+width*.07 || r-l<width*.12 ||
    b-t<height*.45 || Math.max(l-left,right-r)<width*.12 ||
    width<height*1.05 || t<0 || b>h)return null;
  const clipped=new Uint8Array(mask.length);
  let mass=0,near=0,far=0;
  for(let y=0;y<h;y++)for(let x=left;x<=right;x++){
    const i=y*w+x;
    if(!mask[i])continue;
    if(x<l)near++;
    else if(x>=r)far++;
    else if(y>=t && y<b){clipped[i]=1;mass++;}
  }
  if(mass<(r-l)*(b-t)*.24)return null;
  if(angled){
    const from=near>far?left:r, end=near>far?l:right+1;
    let slim=0;
    for(let x=from;x<end;x++){
      let n=0;
      for(let y=t;y<b;y++)n+=mask[y*w+x];
      if(n>=2 && n<height*.44)slim++;
    }
    if(end-from<width*.22 || slim<(end-from)*.66)return null;
  }else if(Math.min(near,far)<width*height*.008)return null;
  return {left:l,top:t,right:r-1,bottom:b-1,width:r-l,height:b-t,mask:clipped,
    diameter:angled?width*1.12:width,band:Math.min(.14,Math.max(.045,(guide.bandPercent||8)/100))};
}

// A setting is taller than the narrow shoulders. Reject open hoop views
// where the upper and lower halves are separated by a substantial gap.
export function measureSetting(shape,w,h){
  const {left,right,top,bottom,width,height,mask}=shape;
  if(width<height*1.05 || width<24)return null;
  let start=w,end=-1;
  const shoulders=[];
  for(let x=left;x<=right;x++){
    let first=h,last=-1,count=0;
    for(let y=top;y<=bottom;y++)if(mask[y*w+x]){
      first=Math.min(first,y);last=y;count++;
    }
    const span=last-first+1;
    if(span>height*.5 && count>span*.66){
      start=Math.min(start,x);end=x;
    }else if(count>1 && span<height*.44)shoulders.push(count);
  }
  if(end<=start || shoulders.length<width*.16)return null;
  const xCoord=x=>Math.round(1000*x/w),yCoord=y=>Math.round(1000*y/h);
  return {category:"ring",bandPercent:100*range(shoulders,.5)[0]/width,
    settingBox:[xCoord(start),yCoord(top),xCoord(end+1),yCoord(bottom+1)]};
}
