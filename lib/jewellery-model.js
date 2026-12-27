import * as T from "three";
import {settingFit} from "./ring-fit.js";
import { outline,distanceField,profilePoint } from "./jewellery-profile.js";

// Refine a rough guide with gradients from the actual photo. Limit the search
// to a few pixels so reflections inside the piece cannot move the whole edge.
function guidedShape(ctx,w,h,paths){
  const pixels=ctx.getImageData(0,0,w,h).data;
  const sample=(x,y)=>4*(Math.max(0,Math.min(h-1,Math.round(y)))*w+Math.max(0,Math.min(w-1,Math.round(x))));
  ctx.clearRect(0,0,w,h);
  ctx.beginPath();
  for(const path of paths){
    let start=true;
    for(let i=0;i<path.length;i+=2){
      const x=path[i]*w/1000,y=path[i+1]*h/1000,j=(i+2)%path.length;
      const dx=path[j]*w/1000-x,dy=path[j+1]*h/1000-y;
      const length=Math.hypot(dx,dy);
      if(!length)continue;
      const nx=-dy/length,ny=dx/length,steps=Math.ceil(length/2);
      for(let k=0;k<steps;k++){
        const px=x+dx*k/steps,py=y+dy*k/steps;
        let score=28,offset=0;
        for(let d=-4;d<=4;d++){
          const a=sample(px+(d-1)*nx,py+(d-1)*ny),b=sample(px+(d+1)*nx,py+(d+1)*ny);
          let change=0;
          for(let ch=0;ch<4;ch++)change=Math.max(change,Math.abs(pixels[a+ch]-pixels[b+ch]));
          change-=Math.abs(d)*10;
          if(change>score){score=change;offset=d;}
        }
        if(start){ctx.moveTo(px+nx*offset,py+ny*offset);start=false;}
        else ctx.lineTo(px+nx*offset,py+ny*offset);
      }
    }
    ctx.closePath();
  }
  ctx.fill("evenodd");
  return outline(ctx.getImageData(0,0,w,h).data,w,h);
}

async function readView(frame,settings,signal){
  const image=await createImageBitmap(frame.file);
  try{
    signal.throwIfAborted();
    const canvas=document.createElement("canvas");
    const scale=320/Math.max(image.width,image.height);
    const w=canvas.width=Math.max(1,Math.round(image.width*scale));
    const h=canvas.height=Math.max(1,Math.round(image.height*scale));
    const ctx=canvas.getContext("2d");
    ctx.drawImage(image,0,0,w,h);
    const data=ctx.getImageData(0,0,w,h).data;
    let shape;
    if(settings.guide?.id===frame.id){
      try{shape=guidedShape(ctx,w,h,settings.guide.contours);}
      catch(e){if(e.message!=="outline")throw e;}
    }
    shape??=outline(data,w,h,settings.tolerance);
    const photo=document.createElement("canvas");
    const size=Math.min(1,1280/Math.max(image.width,image.height));
    photo.width=Math.max(1,Math.round(image.width*size));
    photo.height=Math.max(1,Math.round(image.height*size));
    photo.getContext("2d").drawImage(image,0,0,photo.width,photo.height);
    const map=new T.CanvasTexture(photo);
    map.colorSpace=T.SRGBColorSpace;
    return {shape,map,w,h};
  }finally{image.close();}
}

function textured(map){
  return new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,
    emissiveIntensity:.38,color:0xaaaaaa,roughness:.30,metalness:.24,envMapIntensity:.76});
}

// Average only along each contour. Never connect disconnected pieces or
// smooth across the gap between the inside and outside of a band.
function soften(positions,edges){
  const sums=new Float32Array(positions.length),degree=new Uint8Array(positions.length/3);
  for(const id of edges)degree[id]++;
  for(let pass=0;pass<9;pass++){
    sums.fill(0);
    for(let k=0;k<edges.length;k++){
      const i=edges[k]*3,j=edges[k^1]*3;
      for(let c=0;c<3;c++)sums[i+c]+=positions[j+c];
    }
    for(let i=0;i<degree.length;i++)if(degree[i]){
      for(let c=0;c<3;c++){
        const k=i*3+c;
        positions[k]+=.5*(sums[k]/degree[i]-positions[k]);
      }
    }
  }
}

export async function jewellery(frames,settings,signal){
  const front=frames.find(f=>f.id===settings.face)||frames[0];
  const back=frames.find(f=>f.id===settings.rear && f!==front);
  const {shape:original,w,h,map}=await readView(front,settings,signal);
  const setting=settings.category==="ring" && settings.guide?.id===front.id && !back
    ? settingFit(original,w,h,settings.guide) : null;
  const shape=setting||original;
  let rear;
  try{
    if(back){
      try{rear=await readView(back,settings,signal);}
      catch(e){if(e.message==="outline")throw Error("rear-outline");throw e;}
    }
    signal.throwIfAborted();
    const {left,top,width,height,mask}=shape;
    const span=setting?.diameter||Math.max(width,height), stride=w+1;
    const distance=distanceField(mask,w,h);
    const metal=new T.MeshStandardMaterial({color:settings.edgeColor,metalness:.92,roughness:.27});
    const materials=[textured(map),rear?textured(rear.map):metal,metal];
    const positions=[],uv=[],faces=[[],[],[]],ids=new Int32Array((w+1)*(h+1)).fill(-1);
    function corner(i,j){
      const k=j*stride+i;
      if(ids[k]>=0)return ids[k];
      const id=ids[k]=positions.length/3;
      const x=(i-left)/width,y=(j-top)/height;
      const neighbours=[(j-1)*w+i-1,(j-1)*w+i,j*w+i-1,j*w+i];
      const radius=neighbours.reduce((m,index)=>Math.max(m,distance[index]||0),0);
      const d=Math.min(1,radius/(span*(settings.category==="necklace"?.012:.047)));
      const [mid,z]=profilePoint(settings.category,2*x-1,1-2*y,d,settings.thickness/100,settings.bend/100);
      const px=(2*x-1)*width/span,py=(1-2*y)*height/span;
      if(setting){
        const crown=Math.min(.36,Math.max(.1,settings.thickness*.013));
        const dome=Math.max(0,1-(2*x-1)**2-(2*y-1)**2);
        positions.push(px,py,crown*(.52+.34*d+.14*dome),px,py,-.035-.045*d);
      }else positions.push(px,py,mid+z,px,py,mid-z);
      uv.push(i/w,1-j/h);
      if(rear)uv.push((rear.shape.left+(1-x)*rear.shape.width)/rear.w,1-(rear.shape.top+y*rear.shape.height)/rear.h);
      else uv.push(0,0);
      return id;
    }
    const edges=[];
    function wall(a,b){
      edges.push(a,b,a+1,b+1);
      faces[2].push(a,a+1,b,b,a+1,b+1);
    }
    for(let y=top;y<=shape.bottom;y++)for(let x=left;x<=shape.right;x++){
      const k=y*w+x;
      if(!mask[k])continue;
      const a=corner(x,y),b=corner(x+1,y),c=corner(x+1,y+1),d=corner(x,y+1);
      faces[0].push(a,d,c,a,c,b);
      faces[1].push(a+1,b+1,c+1,a+1,c+1,d+1);
      if(!mask[k-w])wall(b,a);
      if(!mask[k+w])wall(d,c);
      if(!x||!mask[k-1])wall(a,d);
      if(x===w-1||!mask[k+1])wall(c,b);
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
    const normals=geometry.attributes.normal;
    soften(normals.array,edges);
    geometry.normalizeNormals();
    const face=new T.Mesh(geometry,materials);
    if(!setting)return {mesh:face,update(){},dispose(){}};
    // Lay the textured setting across the top of a continuous rounded hoop.
    const root=new T.Group();
    const radius=1-setting.band;
    const band=new T.TorusGeometry(radius,setting.band,36,192);
    const position=band.getAttribute("position");
    for(let i=0;i<position.count;i++){
      const y=position.getY(i);
      const shoulder=Math.max(0,(y-.55)/.45);
      position.setZ(i,position.getZ(i)*(1.08+.44*shoulder**2));
    }
    band.computeVertexNormals();
    face.rotation.x=-Math.PI/2;
    face.position.y=radius;
    root.add(new T.Mesh(band,metal),face);
    return {mesh:root,cluster:true,update(){},dispose(){}};
  }catch(error){map.dispose();rear?.map.dispose();throw error;}
}
