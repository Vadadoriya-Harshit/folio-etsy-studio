import * as T from "three";
import { sample } from "./product-shape";

// A shared offscreen WebGL context keeps scrubbing and repeated exports bounded.
let engine;
function studio() {
  if (!engine) {
    const canvas=document.createElement("canvas");
    const context=canvas.getContext("webgl2",{alpha:true,antialias:true});
    if (!context) throw Error("webgl");
    engine=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
    engine.setClearColor(0,0);
  }
  return engine;
}

// Soft boxes and dark flags reflected in view space, no external HDR assets.
function polished(hex, crystal=false) {
  return new T.ShaderMaterial({
    uniforms:{tint:{value:new T.Color(hex)}, crystal:{value:crystal}},
    vertexShader:`
      varying vec3 N, V;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        V=-p.xyz;
        N=normalMatrix*normal;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 N, V;
      uniform vec3 tint;
      uniform bool crystal;
      float strip(float x,float w){return 1.-smoothstep(w*0.65,w,abs(x));}
      void main(){
        vec3 n=normalize(N),v=normalize(V),r=reflect(-v,n);
        float edge=pow(1.-max(dot(v,n),0.),3.);
        float key=strip(r.x+.42*r.y+.38,.19);
        float rim=strip(r.x-.28*r.y-.72,.095);
        float top=strip(r.y-.62,.29);
        float shade=.14+.48*(r.y*.5+.5)+.23*r.z*r.z;
        shade*=1.-.88*strip(r.y+.24,.11);
        vec3 col=tint*(shade+1.6*key+1.2*top+2.*rim);
        col+=vec3(.30*edge+.34*key*top+.7*rim*top);
        if(crystal){
          float flash=pow(abs(sin(7.*r.x+4.*r.z+2.*r.y)),6.);
          col=tint*(.25+2.1*flash+1.4*key)+vec3(.48*flash*top+.3*rim+.24*edge);
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  });
}

function ring(group, opts) {
  const metal=polished(opts.metal), radius=opts.band/100;
  function add(geo,material,x,y,z) {
    const mesh=new T.Mesh(geo,material);
    mesh.position.set(x,y,z); group.add(mesh);
    return mesh;
  }
  const hoop=add(new T.TorusGeometry(1,radius,36,152),metal,0,0,0);
  hoop.scale.z=1.35;
  if (!opts.jewel) return;
  const w=opts.jewel/100, base=1+radius*.45;
  add(new T.CylinderGeometry(w*.97,w*.51,w*.53,48),metal,0,base+w*.18,0);
  add(new T.CylinderGeometry(w*1.02,w*1.02,w*.075,64),metal,0,base+w*.46,0);
  const cut=polished(opts.stone,true);
  const crown=new T.CylinderGeometry(.57*w,w,.33*w,12,1,true).toNonIndexed();
  crown.computeVertexNormals();
  add(crown,cut,0,base+w*.665,0);
  add(new T.CylinderGeometry(.57*w,.57*w,.025*w,12),cut,0,base+w*.83,0);
  for (let k=0;k<4;k++) {
    const a=(k+.5)*Math.PI/2;
    const prong=add(new T.SphereGeometry(w*.094,16,12),metal,.94*w*Math.cos(a),base+w*.51,.94*w*Math.sin(a));
    prong.scale.y=1.7;
  }
}

// Distances to the silhouette boundary define a rounded cross-section.
// Both surfaces meet at depth zero, including the edges of interior holes.
function surface(group, image, depth) {
  const {n,data,mask,l,r,top,bottom}=sample(image);
  const d=Float32Array.from(mask,v=>v?n:0);
  for (let i=0;i<d.length;i++) {
    if (i%n===0 || i<n || i%n===n-1 || i>=n*(n-1)) d[i]=0;
    else d[i]=Math.min(d[i],1+d[i-1],1+d[i-n],1.414+d[i-n-1],1.414+d[i-n+1]);
  }
  for(let i=d.length-n-2;i>n;i--) if(d[i]) d[i]=Math.min(d[i],1+d[i+1],1+d[i+n],1.414+d[i+n+1],1.414+d[i+n-1]);
  const scale=2/Math.max(r-l,bottom-top), max=Math.max(1,d.reduce((a,b)=>Math.max(a,b),0));
  const points=[],colors=[],indices=[],rgb=new T.Color();
  for (const sign of [1,-1]) {
    const start=points.length/3;
    for (let i=0;i<d.length;i++) {
      const x=i%n,y=Math.floor(i/n),u=d[i]/max;
      points.push((Math.min(r+1,Math.max(l-1,x))-(l+r)/2)*scale,((bottom+top)/2-Math.min(bottom+1,Math.max(top-1,y)))*scale,sign*depth/100*Math.sqrt(u*(2-u)));
      const j=4*i;
      rgb.setRGB(data[j]/255,data[j+1]/255,data[j+2]/255,T.SRGBColorSpace);
      colors.push(rgb.r,rgb.g,rgb.b);
      if (!x || !y) continue;
      const k=start+i;
      if (d[i] || d[i-n] || d[i-1] || d[i-n-1]) {
        if(sign>0) indices.push(k-n-1,k-1,k,k-n-1,k,k-n);
        else indices.push(k-n-1,k,k-1,k-n-1,k-n,k);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(points,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  group.add(new T.Mesh(geometry,new T.MeshPhongMaterial({vertexColors:true,shininess:52,specular:0x383838})));
}

export function buildModel(image, options) {
  const gpu=studio(), scene=new T.Scene(), object=new T.Group();
  const camera=new T.PerspectiveCamera(32,1,.1,30);
  const isRing=options.shape==="ring";
  if (isRing) ring(object,options);
  else surface(object,image,options.depth);
  const box=new T.Box3().setFromObject(object);
  const center=box.getCenter(new T.Vector3());
  const extent=box.getSize(new T.Vector3());
  const size=Math.max(extent.x,extent.y,extent.z);
  object.position.copy(center).multiplyScalar(-1);
  const pivot=new T.Group();
  pivot.add(object);
  scene.add(pivot,new T.HemisphereLight(0xffffff,0xffeadc,1.65));
  const light=new T.DirectionalLight(0xfffcf5,2);
  light.position.set(-4,6,6); scene.add(light);
  camera.position.set(0,size*.65,size*2.21);
  camera.lookAt(0,-size*.018,0);
  return {
    draw(ctx,angle) {
      const s=ctx.canvas.width;
      if(gpu.domElement.width!==s) gpu.setSize(s,s,false);
      pivot.rotation.y=angle;
      gpu.render(scene,camera);
      const bg=ctx.createLinearGradient(0,0,0,s);
      bg.addColorStop(0,"#f3f1ed"); bg.addColorStop(.64,"#fff"); bg.addColorStop(1,"#ede9e5");
      ctx.fillStyle=bg; ctx.fillRect(0,0,s,s);
      ctx.save();
      ctx.translate(s*.5,s*(.5+.34*extent.y/size));
      ctx.scale(s*(.11+.24*Math.abs(Math.cos(angle))*extent.x/size),s*.045);
      const shadow=ctx.createRadialGradient(0,0,0,0,0,1);
      shadow.addColorStop(0,"#31201749"); shadow.addColorStop(1,"#31201700");
      ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2);ctx.restore();
      ctx.drawImage(gpu.domElement,0,0);
      ctx.font="500 "+Math.round(s*.024)+"px sans-serif";
      ctx.fillStyle="#534e60";ctx.textAlign="center";
      ctx.fillText("Simulated 3D view",s/2,s*.964);
    },
    dispose() {
      object.traverse(mesh=>{ mesh.geometry?.dispose(); mesh.material?.dispose(); });
      gpu.renderLists.dispose();
    }
  };
}
