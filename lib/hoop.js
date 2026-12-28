// Find the finger opening of a ring photographed straight through the band.
// Pure geometry on the background mask, so it works for any metal or stone colour.
// Returns null unless there is one clearly round enclosed opening with a band around it.
export function detectHoop(shape,w,h){
  const {mask,left,right,top,bottom}=shape;
  const sw=right-left+1,sh=bottom-top+1;
  const seen=new Uint8Array(w*h),queue=new Int32Array(w*h);
  function fill(start,mark){
    let head=0,end=1,l=w,r=0,t=h,b=0;
    queue[0]=start;seen[start]=mark;
    while(head<end){
      const j=queue[head++],x=j%w,y=(j-x)/w;
      if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y;
      for(const k of [y?j-w:-1,y<h-1?j+w:-1,x?j-1:-1,x<w-1?j+1:-1]){
        if(k>=0 && !mask[k] && !seen[k]){seen[k]=mark;queue[end++]=k;}
      }
    }
    return {size:end,l,r,t,b};
  }
  // Background connected to the border is outside; everything else is enclosed.
  for(let x=0;x<w;x++)for(const y of [0,h-1]){
    const k=y*w+x;
    if(!mask[k] && !seen[k])fill(k,1);
  }
  for(let y=0;y<h;y++)for(const x of [0,w-1]){
    const k=y*w+x;
    if(!mask[k] && !seen[k])fill(k,1);
  }
  let hole=null;
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
    const k=y*w+x;
    if(mask[k] || seen[k])continue;
    const part=fill(k,2);
    if(!hole || part.size>hole.size)hole=part;
  }
  if(!hole)return null;
  const bw=hole.r-hole.l+1,bh=hole.b-hole.t+1;
  const round=hole.size/(bw*bh);
  if(hole.size<sw*sh*.07 || bw<sw*.38 || bw/bh<.7 || bw/bh>1.45 || round<.62 || round>.9)return null;
  const hx=(hole.l+hole.r+1)/2,hy=(hole.t+hole.b+1)/2;
  if(hy<top+sh*.35)return null;
  const median=a=>a.length?a.sort((p,q)=>p-q)[a.length>>1]:0;
  // Distance to the outer silhouette, stepping over slits inside a split band.
  const run=(x,y,dx,dy)=>{
    let n=0,last=0;
    while(x>=0 && y>=0 && x<w && y<h && seen[y*w+x]!==1){
      n++;
      if(mask[y*w+x])last=n;
      x+=dx;y+=dy;
    }
    return last;
  };
  const below=[],sides=[];
  for(let k=-2;k<=2;k++){
    below.push(run(Math.round(hx+k*bw*.06),hole.b+1,0,1));
    const y=Math.round(hy+k*bh*.06);
    sides.push(run(hole.l-1,y,-1,0),run(hole.r+1,y,1,0));
  }
  const ty=median(below),tx=median(sides.filter(n=>n>0));
  const thin=Math.min(tx||ty,ty);
  if(thin<bw*.035 || Math.max(tx,ty)>bw*.34 || ty<2)return null;
  return {hx,hy,rx:bw/2,ry:bh/2,tx:tx||ty,ty,holeTop:hole.t,holeBottom:hole.b};
}
