// Sample a centered, white-background product. Measurements are ratios, not real units.
export function measure(data, n) {
  const mask = new Uint8Array(n*n);
  let l=n, r=-1, top=n, bottom=-1;
  for (let i=0; i<mask.length; i++) {
    const x=i%n, y=Math.floor(i/n), k=i*4;
    if (Math.min(data[k], data[k+1], data[k+2]) > 229) continue;
    mask[i]=1;
    l=Math.min(l,x); r=Math.max(r,x);
    top=Math.min(top,y); bottom=Math.max(bottom,y);
  }
  if (r-l<5 || bottom-top<5) throw Error("matte");
  const width=r-l+1, height=bottom-top+1, center=(l+r)/2;
  let through=0, thickness=0, crown=0;
  const band=[], gem=[];
  for (let y=top; y<=bottom; y++) {
    const v=(y-top)/height;
    let first=n,last=-1,total=0;
    for (let x=l; x<=r; x++) {
      const i=y*n+x;
      if (!mask[i]) continue;
      first=Math.min(first,x); last=x; total++;
      if (v>0.6 || (v<0.24 && Math.abs(x-center)<width*0.24)) {
        const rgb=Array.from(data.subarray(4*i,4*i+3));
        if (v>0.6) band.push(rgb);
        else gem.push(rgb);
      }
    }
    if (v<0.16) crown=Math.max(crown,last-first+1);
    if (v>0.36 && v<0.73 && last-first>width*0.58 && total<width*0.53 && !mask[y*n+Math.floor(center)]) {
      through++; thickness+=total/width;
    }
  }
  const color=(list,fallback)=>{
    if (!list.length) return fallback;
    list.sort((a,b)=> (a[0]+a[1]+a[2])-(b[0]+b[1]+b[2]));
    return "#"+list[Math.floor(list.length*0.55)].map(c=>c.toString(16).padStart(2,"0")).join("");
  };
  const metal=color(band,"#cc984c"), stone=color(gem,metal);
  const ring=through>height*0.21 && width/height>0.58 && width/height<1.45;
  const contrast=[1,3,5].some(i=>Math.abs(parseInt(metal.slice(i,i+2),16)-parseInt(stone.slice(i,i+2),16))>48);
  const settings={ shape:ring?"ring":"surface", metal, stone,
    band:Math.max(5, Math.min(21, Math.round(through ? thickness/through*56 : 11))),
    jewel:ring && (contrast || height>width*1.14) ? Math.min(58,Math.max(15,Math.round(crown/width*100))) : 0,
    depth:28 };
  return {mask,l,r,top,bottom,settings};
}

export function sample(canvas) {
  const n=224, c=document.createElement("canvas");
  c.width=c.height=n;
  const ctx=c.getContext("2d");
  ctx.drawImage(canvas,0,0,n,n);
  const data=ctx.getImageData(0,0,n,n).data;
  return { ...measure(data,n),n,data };
}
