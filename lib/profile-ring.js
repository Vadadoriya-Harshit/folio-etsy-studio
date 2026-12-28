import * as T from "three";
import {readView,textured,soften} from "./jewellery-model.js";
import {detectHoop} from "./hoop.js";
import {distanceField,cleanComponents} from "./jewellery-profile.js";

// A ring photographed straight through the finger opening. The band is rebuilt as a
// real round hoop, the setting above it is extruded from the photo outline.
// Band width and the setting's depth are estimates; the reverse is plain metal.
export async function profileRing(frames,settings,signal){
  const frame=frames.find(f=>f.id===settings.face && f.hoop) || frames.find(f=>f.hoop) || frames[0];
  const {shape,w,h,map}=await readView(frame,settings,signal);
  try{
    const hoop=detectHoop(shape,w,h);
    if(!hoop)throw Error("outline");
    signal.throwIfAborted();
    const {hx,hy,rx,tx,ty}=hoop,unit=rx;
    const world=(px,py)=>[(px-hx)/unit,(hy-py)/unit];
    const thick=(tx+ty)/2/unit;
    const wide=Math.max(.14,Math.min(.55,thick*1.5*settings.bandWidth/100));

    // Metal colour: median of the band pixels, unless the seller picked one.
    const canvas=document.createElement("canvas");
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    ctx.drawImage(map.image,0,0,w,h);
    const pixels=ctx.getImageData(0,0,w,h).data;
    const sample=[];
    for(let y=shape.top;y<=shape.bottom;y++)for(let x=shape.left;x<=shape.right;x++){
      const k4=4*(y*w+x);
      if(!shape.mask[y*w+x])continue;
      const e=((x+.5-hx)/(hoop.rx+tx))**2+((y+.5-hy)/(hoop.ry+ty))**2;
      if(e>1 || y<hy)continue;
      const r=pixels[k4],g=pixels[k4+1],b=pixels[k4+2],top=Math.max(r,g,b);
      if(top<80)continue;
      sample.push([(top-Math.min(r,g,b))/top,r,g,b]);
    }
    sample.sort((p,q)=>p[0]-q[0]);
    const mid=sample.slice(Math.floor(sample.length*.55),Math.max(Math.floor(sample.length*.55)+1,Math.floor(sample.length*.85)));
    const median=c=>mid.map(p=>p[c]).sort((p,q)=>p-q)[mid.length>>1]??200;
    const measured=new T.Color().setRGB(median(1)/255,median(2)/255,median(3)/255,T.SRGBColorSpace);
    const color=settings.metal?new T.Color(settings.metal):measured;
    const metal=new T.MeshPhysicalMaterial({color,metalness:.95,roughness:.2,envMapIntensity:1.35,clearcoat:.2,clearcoatRoughness:.12,side:T.DoubleSide});
    const root=new T.Group();

    // Hoop: a rounded-rectangle section swept around the finger axis.
    const A=hoop.rx+tx/2,B=hoop.ry+ty/2;
    const segments=220,section=44,power=3.2;
    const position=[],index=[];
    for(let i=0;i<=segments;i++){
      const a=i/segments*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
      const nx=c/A,ny=s/B,len=Math.hypot(nx,ny),ox=nx/len,oy=ny/len;
      for(let j=0;j<section;j++){
        const b=j/section*Math.PI*2,cb=Math.cos(b),sb=Math.sin(b);
        const r=Math.sign(cb)*Math.abs(cb)**(2/power)*thick/2;
        const z=Math.sign(sb)*Math.abs(sb)**(2/power)*wide/2;
        position.push(((A*c+ox*r*unit)/unit),((B*s+oy*r*unit)/unit),z);
      }
    }
    for(let i=0;i<segments;i++)for(let j=0;j<section;j++){
      const p=i*section+j,q=i*section+(j+1)%section,u=p+section,v=q+section;
      index.push(p,u,q,q,u,v);
    }
    const ring=new T.BufferGeometry();
    ring.setAttribute("position",new T.Float32BufferAttribute(position,3));
    ring.setIndex(index);
    ring.computeVertexNormals();
    root.add(new T.Mesh(ring,metal));

    // Front face of the hoop carries the real photo so 0° matches your picture.
    const face=[],uv=[],faceIndex=[];
    const inner=.5*thick*.92;
    for(let i=0;i<=segments;i++){
      const a=i/segments*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
      const nx=c/A,ny=s/B,len=Math.hypot(nx,ny),ox=nx/len,oy=ny/len;
      for(const r of [-inner,inner]){
        const x=(A*c)/unit+ox*r,y=(B*s)/unit+oy*r;
        face.push(x,y,wide/2+.004);
        uv.push((hx+x*unit)/w,1-(hy-y*unit)/h);
      }
    }
    for(let i=0;i<segments;i++){
      const p=i*2;
      faceIndex.push(p,p+1,p+2,p+2,p+1,p+3);
    }
    const front=new T.BufferGeometry();
    front.setAttribute("position",new T.Float32BufferAttribute(face,3));
    front.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    front.setIndex(faceIndex);
    front.computeVertexNormals();
    const decal=textured(map);
    decal.polygonOffset=true;decal.polygonOffsetFactor=-2;decal.polygonOffsetUnits=-2;
    root.add(new T.Mesh(front,decal));

    // Setting: whatever sticks out beyond the hoop's outer edge.
    const head=new Uint8Array(w*h);
    const ox=hoop.rx+tx+1.5,oy=hoop.ry+ty+1.5;
    let count=0;
    for(let y=shape.top;y<=shape.bottom;y++)for(let x=shape.left;x<=shape.right;x++){
      if(!shape.mask[y*w+x])continue;
      if(((x+.5-hx)/ox)**2+((y+.5-hy)/oy)**2<=1)continue;
      head[y*w+x]=1;count++;
    }
    if(count>w*h*.004){
      open(head,w,h,2);
      let parts=true;
      try{cleanComponents(head,w,h,false,false);}catch{parts=false;}
      if(parts)root.add(extrude(head,w,h,hoop,unit,map,metal,settings,shape));
    }
    return {mesh:root,cluster:true,profile:true,update(){},dispose(){root.traverse(o=>o.geometry?.dispose());decal.dispose();metal.dispose();}};
  }catch(error){map.dispose();throw error;}
}

// Morphological opening: removes slivers thinner than 2r+1 pixels.
function open(mask,w,h,r){
  const pass=(src,grow)=>{
    const out=new Uint8Array(src.length),tmp=new Uint8Array(src.length);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      let v=grow?0:1;
      for(let k=-r;k<=r;k++){const xx=x+k;const a=xx<0||xx>=w?0:src[y*w+xx];if(grow?a:!a){v=grow?1:0;break;}}
      tmp[y*w+x]=v;
    }
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      let v=grow?0:1;
      for(let k=-r;k<=r;k++){const yy=y+k;const a=yy<0||yy>=h?0:tmp[yy*w+x];if(grow?a:!a){v=grow?1:0;break;}}
      out[y*w+x]=v;
    }
    return out;
  };
  const original=mask.slice(),eroded=pass(mask,false),grown=pass(eroded,true);
  for(let i=0;i<mask.length;i++)mask[i]=original[i]&grown[i];
}

function extrude(head,w,h,hoop,unit,map,metal,settings,shape){
  let l=w,r=0,t=h,b=0;
  for(let i=0;i<head.length;i++)if(head[i]){
    const x=i%w,y=(i-x)/w;
    if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y;
  }
  // The centre stone's width sets how deep the setting is.
  const rows=[];
  for(let y=t;y<t+Math.max(4,(b-t)*.3);y++){
    let n=0;
    for(let x=l;x<=r;x++)n+=head[y*w+x];
    if(n)rows.push(n);
  }
  const crown=rows.sort((p,q)=>p-q)[rows.length>>1]||(r-l);
  const half=Math.max(.1,Math.min(.7,crown/unit*.34))*settings.headDepth/100;
  const distance=distanceField(head,w,h);
  const round=Math.max(6,crown*.12);
  const stride=w+1,ids=new Int32Array((w+1)*(h+1)).fill(-1);
  const positions=[],uv=[],faces=[[],[],[]],edges=[];
  function corner(i,j){
    const k=j*stride+i;
    if(ids[k]>=0)return ids[k];
    const id=ids[k]=positions.length/3;
    let near=0;
    for(const n of [i?(j-1)*w+i-1:-1,i<w?(j-1)*w+i:-1,i?j*w+i-1:-1,i<w?j*w+i:-1])
      if(n>=0 && n<distance.length)near=Math.max(near,distance[n]||0);
    const d=Math.min(1,near/round),z=half*Math.sqrt(d*(2-d));
    const x=(i-hoop.hx)/unit,y=(hoop.hy-j)/unit;
    positions.push(x,y,z,x,y,-z);
    uv.push(i/w,1-j/h,0,0);
    return id;
  }
  function wall(a,b){
    edges.push(a,b,a+1,b+1);
    faces[2].push(a,a+1,b,b,a+1,b+1);
  }
  for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
    const k=y*w+x;
    if(!head[k])continue;
    const a=corner(x,y),p=corner(x+1,y),c=corner(x+1,y+1),d=corner(x,y+1);
    faces[0].push(a,d,c,a,c,p);
    faces[1].push(a+1,p+1,c+1,a+1,c+1,d+1);
    if(!head[k-w])wall(p,a);
    if(!head[k+w])wall(d,c);
    if(!x||!head[k-1])wall(a,d);
    if(x===w-1||!head[k+1])wall(c,p);
  }
  soften(positions,edges);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(faces.flat());
  let start=0;
  for(const [index,group] of faces.entries()){
    geometry.addGroup(start,group.length,index);
    start+=group.length;
  }
  geometry.computeVertexNormals();
  soften(geometry.attributes.normal.array,edges);
  geometry.normalizeNormals();
  return new T.Mesh(geometry,[textured(map),metal,metal]);
}
