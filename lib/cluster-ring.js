import * as T from "three";
import {ringFit} from "./ring-fit.js";

// Fit a step-cut ring in units of the centre stone. No preset side-stone count.
// Image coordinates supply the face textures. Depth and hidden surfaces are estimates.
export async function cluster(frames,settings,signal) {
  const fit=ringFit(frames,true);
  if(!fit)throw Error("profile");
  const f=fit.front;
  const source=await createImageBitmap(frames[f.index].file);
  if(signal.aborted){source.close();throw Error("cancelled");}
  const root=new T.Group();
  const width=fit.width*settings.headSize/100,length=fit.length*settings.headSize/100;
  const band=fit.shank*settings.bandSize/100;
  // Orthographic projection from the measured face onto each visible surface.
  // Keep one high-resolution source, rather than recropping individual stones.
  const photo=document.createElement("canvas");
  const unit=320, cx=unit*1.3, cy=Math.ceil(unit*f.aspect*.6);
  photo.width=cx*2; photo.height=cy*2;
  const ctx=photo.getContext("2d",{willReadFrequently:true});
  const scale=unit/(source.width*f.w);
  ctx.drawImage(source,cx-f.x*source.width*scale,cy-f.y*source.height*scale,source.width*scale,source.height*scale);
  source.close();
  const pixels=ctx.getImageData(0,0,photo.width,photo.height).data;
  const texture=new T.CanvasTexture(photo);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  const gold=new T.MeshPhysicalMaterial({color:settings.edgeColor||0xffce93,metalness:.96,roughness:.16,envMapIntensity:1.4,clearcoat:.18,clearcoatRoughness:.12});
  const surface=(strength,roughness)=>new T.MeshPhysicalMaterial({
    map:texture,emissiveMap:texture,emissive:0xffffff,emissiveIntensity:strength,
    color:0x808080,roughness,metalness:.13,envMapIntensity:.64,
    clearcoat:.08,clearcoatRoughness:.23,ior:1.38,side:T.DoubleSide});
  function add(parent,geo,mat,x=0,y=0,z=0){
    const mesh=new T.Mesh(geo,mat);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  const hoop=add(root,new T.TorusGeometry(1,band*.84,36,160),gold);
  const vertices=hoop.geometry.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const shoulder=Math.max(0,(vertices.getY(i)-.5)*2);
    vertices.setZ(i,vertices.getZ(i)*(1.16+.26*shoulder**2));
  }
  hoop.geometry.computeVertexNormals();
  // Successive clipped rectangular contours form the basket, girdle and crown.
  function octagon(w,h,cut){
    const x=w/2,z=h/2,c=cut*w;
    return [[-x+c,-z],[x-c,-z],[x,-z+c],[x,z-c],[x-c,z],[-x+c,z],[-x,z-c],[-x,-z+c]];
  }
  function facets(outline,rows,mat,parent,cap=true){
    const coords=[],uv=[];
    const push=([x,z],row)=>{
      coords.push(x*row[0],row[1],z*row[0]);
      uv.push(.5+x*row[0]*unit/photo.width,.5-z*row[0]*unit*f.aspect/photo.height);
    };
    for(let i=0;i<outline.length;i++){
      const a=outline[i],b=outline[(i+1)%outline.length];
      for(let j=1;j<rows.length;j++){
        const prev=rows[j-1],next=rows[j];
        push(a,prev);push(a,next);push(b,next);
        push(a,prev);push(b,next);push(b,prev);
      }
      if(cap){
        push(a,rows.at(-1));push([0,0],rows.at(-1));push(b,rows.at(-1));
        push(a,rows[0]);push(b,rows[0]);push([0,0],rows[0]);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(coords,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();
    mat.side=T.DoubleSide;
    return add(parent,geo,mat);
  }
  const head=new T.Group();
  root.add(head);
  head.position.y=1+band*.45;
  head.scale.set(width,width,length);
  const outline=octagon(1,1,.115);
  facets(outline,[[.72,-.05],[.8,-.014],[.94,.17],[.99,.225],[1,.25],[.97,.268]],gold,head);

  const gem=surface(.52,.21);
  facets(outline,[[.982,.258],[1,.30],[.946,.37],[.81,.453],[.68,.49]],gem,head);
  // Raise only corner mounts whose colour is present in the actual crop.
  for(const sx of [-1,1])for(const sz of [-1,1]){
    let warm=0;
    for(let x=.36;x<.5;x+=.01)for(let z=.39;z<.5;z+=.01){
      const k=4*(Math.round(cy+sz*z*f.aspect*unit)*photo.width+Math.round(cx+sx*x*unit));
      if(pixels[k]>pixels[k+2]+32 && pixels[k+1]>pixels[k+2]+7)warm++;
    }
    if(warm<24)continue;
    const post=add(head,new T.SphereGeometry(1,18,12),gold,sx*.455,.29,sz*.461);
    post.scale.set(.052,.214,.036);
    const claw=add(head,new T.SphereGeometry(1,20,14),gold,sx*.415,.431,sz*.418);
    claw.scale.set(.054,.132,.041);
    claw.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(-sx,.97,-sz).normalize());
  }
  // Recover each shoulder independently. A polished plain band has little
  // local contrast. Facets, beads and edge highlights have much more.
  const index=(x,y)=>4*(y*photo.width+x);
  function contrast(x,y){
    let lo=255,hi=0;
    for(let v=-4;v<=4;v+=2)for(let u=-4;u<=4;u+=2){
      const k=index(x+u,y+v),l=pixels[k+1];
      lo=Math.min(lo,l);hi=Math.max(hi,l);
    }
    return hi-lo;
  }
  const inlay=surface(.55,.23);
  // The centre stone is surrounded by small mounts in some designs. Trace
  // outwards from its edge instead of filling a rectangle across the gaps.
  for(const sign of [-1,1]){
    const rows=[],start=.475;
    const extent=Math.floor(unit*Math.min(1.19,.425/f.ratio));
    const n=Math.round(unit*f.aspect*.44);
    for(let dy=-n;dy<=n;dy+=2){
      let last=0,hits=0;
      for(let dx=Math.round(unit*start);dx<extent;dx+=2){
        const x=cx+sign*dx,y=cy+dy;
        if(contrast(x,y)<36)continue;
        if(last && dx-last>unit*.12)break;
        last=dx;hits++;
      }
      rows.push({z:dy/unit,edge:hits>3?Math.max(start,(last-4)/unit):start});
    }
    // A rounded contour keeps the photo registered while avoiding stair steps.
    for(let i=0;i<rows.length;i++){
      const values=rows.slice(Math.max(0,i-7),i+8).map(r=>r.edge).sort((a,b)=>a-b);
      rows[i].radius=values[values.length>>1];
    }
    if(!rows.some(row=>row.radius>start+.04))continue;
    const position=[],uv=[],triangles=[],walls=[],steps=44;
    for(let i=0;i<rows.length;i++){
      const row=rows[i],samples=rows.slice(Math.max(0,i-8),i+9);
      const edge=samples.reduce((v,q)=>v+q.radius,0)/samples.length;
      for(let j=0;j<=steps;j++){
        const t=j/steps,dx=start+(edge-start)*t,x=dx*width;
        const base=Math.sqrt(Math.max(.04,1-x*x));
        const margin=Math.min((1-t)*(edge-start), (rows.length-1-i)*2/unit,i*2/unit);
        const bevel=Math.min(1,margin/.055);
        const fall=Math.min(1,Math.max(0,(dx-.67)/.39));
        const elevation=(1-fall)*.17+.026;
        const top=base+band*.82+elevation-.055*(1-bevel)**2;
        const floor=base+band*.18-.015;
        const u=cx+sign*dx*unit,v=cy+row.z*unit;
        position.push(sign*x,top,row.z*width,sign*x*(1-.055*t),floor,row.z*width*.92);
        uv.push(u/photo.width,1-v/photo.height,0,0);
        const a=position.length/3-2,b=a-2,c=a-2*(steps+1),d=c-2;
        if(i && j){
          triangles.push(a,b,c,c,b,d);
          walls.push(a+1,c+1,b+1,c+1,d+1,b+1);
        }
        if(i && (j===0||j===steps))walls.push(a,c,a+1,c,c+1,a+1);
        if(j && (i===0||i===rows.length-1))walls.push(a,b,a+1,b,b+1,a+1);
      }
    }
    if(sign<0){triangles.reverse();walls.reverse();}
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(position,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    geo.setIndex(triangles.concat(walls));
    geo.addGroup(0,triangles.length,0);
    geo.addGroup(triangles.length,walls.length,1);
    geo.computeVertexNormals();
    add(root,geo,[inlay,gold]);
  }
  // Keep the setting upright during the orbit, like a tilted turntable.
  root.rotation.x=.60;
  return {mesh:root,cluster:true,tilted:true,update(){},dispose(){}};
}
