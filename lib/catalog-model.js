import {projectedBounds,framingPath} from "./spin-framing.js";
import { track } from "./orbit.js";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

let gpu, environment;
function studio() {
  if (!gpu) {
    const canvas=document.createElement("canvas");
    const context=canvas.getContext("webgl2",{alpha:true,antialias:true});
    if (!context) throw Error("Enable WebGL 2 to render your model.");
    gpu=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
    gpu.setClearColor(0,0);
    const room=new RoomEnvironment(), filter=new T.PMREMGenerator(gpu);
    environment=filter.fromScene(room,0.04);
    room.dispose();
    filter.dispose();
  }
  return gpu;
}

export async function openProduct(file) {
  const bytes=await file.arrayBuffer();
  const header=new DataView(bytes);
  if (bytes.byteLength<20 || header.getUint32(0,true)!==0x46546c67 || header.getUint32(4,true)!==2)
    throw Error("Choose a binary GLB 2.0 model.");
  const jsonLength=header.getUint32(12,true);
  if (jsonLength>bytes.byteLength-20) throw Error("Invalid GLB header.");
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,jsonLength)));
  if ([...(doc.images||[]),...(doc.buffers||[])].some(item=>item.uri!=null))
    throw Error("Export a self-contained GLB with embedded textures.");
  const manager=new T.LoadingManager();
  manager.setURLModifier(url=>{
    if (!url.startsWith("blob:")) throw Error("External assets are disabled.");
    return url;
  });
  const renderer=studio();
  const gltf=await new GLTFLoader(manager).parseAsync(bytes,"");
  return prepare(renderer,gltf.scene);
}

export async function openPhotos(frames,settings,signal){
  const renderer=studio();
  const model=settings.jewellery
    ? await (await import("./jewellery-model")).jewellery(frames,settings,signal)
    : settings.profile
    ? await (await import("./profile-ring")).profileRing(frames,settings,signal)
    : settings.cluster
    ? await (await import("./cluster-ring")).cluster(frames,settings,signal)
    : await (await import("./photo-sculpt")).sculpt(frames,settings,signal);
  // Center the group, keeping the measured local coordinates for UV projection.
  const root=new T.Group();
  root.add(model.mesh);
  return prepare(renderer,root,model);
}

function prepare(renderer,object,model){
  const scene=new T.Scene(), pivot=new T.Group();
  const materials=new Set(), geometries=new Set(), textures=new Set();
  object.traverse(child=>{
    if (child.isLight) child.visible=false;
    if (!child.geometry) return;
    geometries.add(child.geometry);
    for(const material of [child.material].flat()) {
      materials.add(material);
      for (const slot of Object.values(material)) if(slot?.isTexture) textures.add(slot);
    }
  });
  function dispose(){
    for(const item of [...geometries,...materials,...textures]) item.dispose();
    for(const texture of textures) texture.image?.close?.();
    model?.dispose();
    renderer.renderLists.dispose();
  }
  const box=new T.Box3().setFromObject(object,true);
  const radius=box.getBoundingSphere(new T.Sphere()).radius;
  if (!geometries.size || !Number.isFinite(radius) || radius<=0) {
    dispose();
    throw Error("No visible product geometry in this model.");
  }
  object.position.sub(box.getCenter(new T.Vector3()));
  pivot.add(object);
  pivot.scale.setScalar(1/radius);
  scene.add(pivot);
  scene.environment=environment.texture;
  scene.environmentIntensity=0.86;
  const light=new T.DirectionalLight(0xfffaf2,1.3);
  light.position.set(-3,5,4); scene.add(light);
  // Photo projections were sampled in a flat image plane. Orthographic
  // framing keeps their proportions independent of the estimated depth.
  const projected=model && !model.cluster;
  const camera=projected ? new T.OrthographicCamera(-1,1,1,-1,.01,20)
    : new T.PerspectiveCamera(31,1,0.01,20);
  // Cache world-space geometry once, including local transforms and instances.
  pivot.updateMatrixWorld(true);
  const chunks=[];
  pivot.traverseVisible(child=>{
    const attr=child.geometry?.getAttribute("position");
    if(!attr || !child.isMesh)return;
    const p=new T.Vector3(),matrix=new T.Matrix4();
    for(let k=0;k<(child.isInstancedMesh?child.count:1);k++){
      if(child.isInstancedMesh){
        child.getMatrixAt(k,matrix);
        matrix.premultiply(child.matrixWorld);
      }else matrix.copy(child.matrixWorld);
      const vertices=new Float32Array(attr.count*3);
      for(let i=0;i<attr.count;i++)child.getVertexPosition(i,p).applyMatrix4(matrix).toArray(vertices,i*3);
      chunks.push(vertices);
    }
  });
  const points=new Float32Array(chunks.reduce((sum,a)=>sum+a.length,0));
  let offset=0;
  for(const a of chunks){points.set(a,offset);offset+=a.length;}
  chunks.length=0;
  const projection=new T.Matrix4();
  const rim=new T.DirectionalLight(0xe2eeff,.55);
  scene.add(rim);
  let fitPath;
  function pose(phase,settings){
      let {angle,pitch,distance,focus}=track(phase,settings);
      if(projected){
        const strength=settings.cinematic?settings.travel/100:0;
        pitch=(settings.elevation-12+strength*12*Math.sin(angle)**2)*Math.PI/180;
      }else if(model?.tilted){
        const strength=settings.cinematic?settings.travel/100:0;
        const u=(1+Math.cos(angle))*.5;
        pitch=Math.min(75,settings.elevation+strength*(20+38*u*u))*Math.PI/180;
        distance=6.8-strength*u;
        focus=strength*settings.focus*.005*u;
      }else if(model?.cluster && !model.profile){
        const u=(1+Math.cos(angle))*.5;
        const travel=settings.cinematic?settings.travel/100:0;
        pitch=Math.min(86,settings.elevation+travel*92*u)*Math.PI/180;
        focus=travel*u*u*(.55+settings.focus*.01);
        distance=4.29-travel*(.5+1.11*u*u);
      }

      const radial=distance*Math.cos(pitch);
      camera.position.set(-radial*Math.sin(angle),distance*Math.sin(pitch),radial*Math.cos(angle));
      camera.lookAt(0,focus,0);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      return {angle,pitch,bounds:projectedBounds(points,projection.elements)};
  }
  return {
    draw(ctx,phase,settings) {
      const {width,height}=ctx.canvas;
      if(renderer.domElement.width!==width || renderer.domElement.height!==height) renderer.setSize(width,height,false);
      if(projected){
        camera.left=-width/height;
        camera.right=width/height;
      }else camera.aspect=width/height;
      fitPath??=framingPath(Array.from({length:48},(_,i)=>pose(i/48,settings).bounds));
      const {angle,pitch,bounds}=pose(phase,settings);
      model?.update(angle);
      const framing=fitPath(phase,bounds);
      const scale=framing.scale*settings.zoom/100;
      const shiftX=settings.x/50-framing.x*scale;
      const shiftY=-settings.y/50-framing.y*scale+.025;
      const crop=new T.Matrix4().set(scale,0,0,shiftX, 0,scale,0,shiftY, 0,0,1,0, 0,0,0,1);
      camera.projectionMatrix.premultiply(crop);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      light.position.set(-3+1.4*Math.sin(angle),5,4+Math.cos(angle));
      rim.position.set(3*Math.cos(angle),2,-4+Math.sin(angle));
      scene.environmentRotation.y=.12*Math.sin(angle);
      renderer.render(scene,camera);
      if(settings.style!=="white"){
        const foot=(1-(bounds.y-bounds.h)*scale-shiftY)/2;
        const centre=(1+bounds.x*scale+shiftX)/2;
        const size=Math.min(width,height);
        const radius=Math.max(.065*size,width*bounds.w*scale*.48);
        // Both contact and diffuse shadows follow the visible base.
        for(const [spread,blur,opacity] of [[1.35,.047,.105],[.74,.013,.15]]){
          ctx.save();
          ctx.translate(centre*width,foot*height+size*.004);
          ctx.scale(radius*spread,size*blur*(1+.6*Math.abs(Math.sin(pitch))));
          const shade=ctx.createRadialGradient(0,0,0,0,0,1);
          shade.addColorStop(0,"rgba(40,27,19,"+opacity+")");
          shade.addColorStop(1,"rgba(40,27,19,0)");
          ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);
          ctx.restore();
        }
      }
      ctx.drawImage(renderer.domElement,0,0);
    },
    dispose
  };
}
