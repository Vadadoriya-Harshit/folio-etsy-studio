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

// For an upright, face-on ring, separate the setting only if both shoulders
// are actually present. Coordinates are in the same grid as the source mask.
export function settingFit(shape,w,h,guide){
  if(!guide?.settingBox || guide.category!=="ring")return null;
  const [l,t,r,b]=guide.settingBox.map((n,i)=>Math.round(n*(i%2?h:w)/1000));
  const {left,right,width,height,mask}=shape;
  if(l-left<width*.05 || right-r<width*.05 || r-l<width*.12 ||
    b-t<height*.45 || (l+r)/2<left+width*.34 || (l+r)/2>left+width*.66 ||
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
  if(mass<(r-l)*(b-t)*.24 || Math.min(near,far)<width*height*.008)return null;
  return {left:l,top:t,right:r-1,bottom:b-1,width:r-l,height:b-t,mask:clipped,
    diameter:width,band:Math.min(.14,Math.max(.045,(guide.bandPercent||8)/100))};
}
