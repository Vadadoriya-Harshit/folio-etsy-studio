// Dimensions are relative visual estimates. No product specifications are inferred.
export const profiles = {
  ring: { label:"Ring", depth:12, tip:"Use a straight view through the band, with the opening visible." },
  earrings: { label:"Earrings", depth:7, tip:"Place the pair upright, side by side with space between them." },
  necklace: { label:"Necklace", depth:3, tip:"Lay out the entire chain in a U shape on a contrasting background." },
  bracelet: { label:"Bracelet", depth:10, tip:"Photograph the loop from above. Keep the clasp visible." },
  pendant: { label:"Pendant", depth:8, tip:"Show the face straight on, including the hanging loop." }
};

const names = [
  ["earrings",/earrings?|jhumk[ai]s?|studs?/],["bracelet",/bracelets?|bangles?|cuffs?/],
  ["necklace",/necklaces?|chains?|chokers?/],["pendant",/pendants?|lockets?/],["ring",/rings?|bands?/]
];

export function profileFromName(name) {
  const tokens=name.toLowerCase().split(/[^a-z]+/);
  return names.find(([,pattern])=>tokens.some(token=>token.match(pattern)?.[0]===token))?.[0];
}

// Segment by distance from the median background. Transparent PNGs use alpha.
// Retain holes and disconnected parts, including a second earring.
export function outline(data,w,h,tolerance=24){
  const channels=[[],[],[],[]];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(x && y && x<w-1 && y<h-1)continue;
    for(let c=0;c<4;c++)channels[c].push(data[4*(y*w+x)+c]);
  }
  const bg=channels.map(a=>a.sort((a,b)=>a-b)[a.length>>1]);
  // Preserve the selected threshold on clean photos. On a shaded backdrop
  // discard border-connected patches and retry with a wider colour range.
  for(let t=tolerance;t<=100;t+=6){
    try{return segment(data,w,h,bg,t,t!==tolerance);}
    catch(e){if(e.message!=="outline" || bg[3]<100)throw e;}
  }
  throw Error("outline");
}

function segment(data,w,h,bg,tolerance,retry){
  const mask=new Uint8Array(w*h);
  const base=Math.min(bg[0],bg[1],bg[2]);
  const neutral=retry && base>150 && Math.max(bg[0],bg[1],bg[2])-base<30;
  let edge=0;
  for(let i=0;i<mask.length;i++){
    const k=4*i;
    if(data[k+3]<100)continue;
    if(neutral){
      const r=data[k],g=data[k+1],b=data[k+2];
      if(Math.max(r,g,b)-Math.min(r,g,b)<tolerance*.67 && Math.min(r,g,b)>base-tolerance*2.1)continue;
    }else if(bg[3]>=100 && Math.max(Math.abs(data[k]-bg[0]),Math.abs(data[k+1]-bg[1]),Math.abs(data[k+2]-bg[2]))<=tolerance)continue;
    mask[i]=1;
    if(i%w===0 || i%w===w-1 || i<w || i>=w*(h-1))edge++;
  }
  if(edge>(w+h)*(retry ? .24 : .1))throw Error("outline");
  const todo=new Int32Array(mask.length), seen=new Uint8Array(mask.length);
  const parts=[];
  let left=w,right=0,top=h,bottom=0,count=0;
  for(let i=0;i<mask.length;i++){
    if(!mask[i]||seen[i])continue;
    let head=0,end=1,l=w,r=0,t=h,b=0;
    todo[0]=i;seen[i]=1;
    while(head<end){
      const j=todo[head++],x=j%w,y=Math.floor(j/w);
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
      for(const a of [j-w,j+w,x?j-1:-1,x<w-1?j+1:-1]){
        if(mask[a]&&!seen[a]){todo[end++]=a;seen[a]=1;}
      }
    }
    if(end<Math.max(5,w*h*.0002) || (retry && (!l || !t || r===w-1 || b===h-1))){
      for(let k=0;k<end;k++)mask[todo[k]]=0;
      continue;
    }
    parts.push({l,r,t,b,size:end});
    left=Math.min(left,l);right=Math.max(right,r);top=Math.min(top,t);bottom=Math.max(bottom,b);
    count+=end;
  }
  if(count<w*h*.003 || count>w*h*.83 || right-left<4 || bottom-top<4)throw Error("outline");
  const width=right-left+1,height=bottom-top+1;
  const [a,b]=parts.sort((x,y)=>y.size-x.size);
  if(retry && (a.size<w*h*.005 || width<.13*w || height<.1*h || left>w*.65 || right<w*.35 || top>h*.68 || bottom<h*.32))throw Error("outline");
  const pair=b && b.size>a.size*.46 && (b.l>a.r||a.l>b.r) && Math.abs(a.t-b.t)<height*.21;
  let gap=0;
  for(let y=top+Math.floor(height*.29);y<top+height*.63;y++){
    let x=left+Math.floor(width/2);
    if(mask[y*w+x])continue;
    let start=x,end=x;
    while(start>left && !mask[y*w+start])start--;
    while(end<right && !mask[y*w+end])end++;
    if(mask[y*w+start] && mask[y*w+end] && end-start>width*.34)gap++;
  }
  const loop=gap>height*.19;
  const category=pair?"earrings":loop?(height>width*1.18?"necklace":width>height*1.25?"bracelet":"ring"):"pendant";
  return {mask,left,right,top,bottom,width,height,category,count,coverage:count/(w*h)};
}

export function suggest(frames){
  const named=frames.map(f=>profileFromName(f.file.name)).find(Boolean);
  const candidates=frames.filter(f=>f.outline);
  const front=candidates.find(f=>/(front|main|hero|cover)/i.test(f.file.name)) ||
    candidates.filter(f=>!/(back|rear|side|profile)/i.test(f.file.name)).sort((a,b)=>b.outline.coverage-a.outline.coverage)[0] || candidates[0];
  if(!front)return null;
  const back=candidates.find(f=>f!==front && /(?:^|[^a-z])(back|rear)(?:[^a-z]|$)/i.test(f.file.name));
  const side=candidates.find(f=>f!==front && f!==back && /(?:^|[^a-z])(side|profile)(?:[^a-z]|$)/i.test(f.file.name));
  const category=named||front.outline.category;
  const depth=side?Math.max(2,Math.min(35,Math.round(100*side.outline.width/Math.max(front.outline.height,front.outline.width)))):profiles[category].depth;
  return {category,face:front.id,rear:back?.id||0,thickness:depth};
}

// Chamfer distance gives each strand its own curved profile.
export function distanceField(mask,w,h){
  const d=Float32Array.from(mask,x=>x?w+h:0);
  for(let i=0;i<d.length;i++){
    if(!d[i])continue;
    if(i<w||i%w===0||i%w===w-1||i>=w*(h-1))d[i]=1;
    else d[i]=Math.min(d[i-1]+1,d[i-w]+1,d[i-w-1]+1.414,d[i-w+1]+1.414);
  }
  for(let i=d.length-w-2;i>w;i--)if(d[i] && i%w && i%w!==w-1)
    d[i]=Math.min(d[i],1+d[i+1],1+d[i+w],1.414+d[i+w-1],1.414+d[i+w+1]);
  return d;
}

export function profilePoint(category,x,y,d,depth,bend){
  const round=Math.sqrt(Math.max(0,d*(2-d)));
  switch(category){
    case "ring":return [0,depth*round];
    case "bracelet":return [bend*.16*(1-x*x),depth*Math.sqrt(round)];
    case "earrings":return [bend*.13*(Math.abs(x)-.45)+bend*.045*y*y,depth*(.25+.75*round)];
    case "necklace":return [bend*(.29*x*x-.075*y),depth*round];
    case "pendant":return [0,depth*(.62+.38*Math.min(1,d*4))];
    default:throw Error("category");
  }
}
