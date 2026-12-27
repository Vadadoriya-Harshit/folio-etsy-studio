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
  const camera=new T.PerspectiveCamera(31,1,0.01,20);
  const ground=new T.Vector3(0,-box.getSize(new T.Vector3()).y/(2*radius),0);
  return {
    draw(ctx,phase,settings) {
      const side=ctx.canvas.width;
      if(renderer.domElement.width!==side) renderer.setSize(side,side,false);
      let {angle,pitch,distance,focus}=track(phase,settings);
      if(model?.cluster){
        const u=(1+Math.cos(angle))*.5;
        const travel=settings.cinematic?settings.travel/100:0;
        pitch=Math.min(86,settings.elevation+travel*92*u)*Math.PI/180;
        focus=travel*u*u*(.55+settings.focus*.01);
        distance=4.29-travel*(.5+1.11*u*u);
      }
      model?.update(angle);
      const radial=distance*Math.cos(pitch);
      camera.position.set(-radial*Math.sin(angle),distance*Math.sin(pitch),radial*Math.cos(angle));
      camera.lookAt(0,focus,0);
      light.position.set(-3+2*Math.sin(angle),5,4+Math.cos(angle));
      renderer.render(scene,camera);
      if(settings.style!=="white" && settings.elevation>=0) {
        const foot=ground.clone().project(camera);
        ctx.save();
        ctx.translate(side/2,model?.cluster ? side*(.873-.12*Math.sin(pitch)) : (1-foot.y)*side/2);
        ctx.scale(side*(model?.cluster ? .34 : .24),side*(model?.cluster ? .066 : .035));
        const shade=ctx.createRadialGradient(0,0,0,0,0,1);
        shade.addColorStop(0,"#20191738");
        shade.addColorStop(1,"#20191700");
        ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);
        ctx.restore();
      }
      ctx.drawImage(renderer.domElement,0,0);
    },
    dispose
  };
}
