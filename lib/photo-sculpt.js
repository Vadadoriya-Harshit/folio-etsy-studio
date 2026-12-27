import * as T from "three";
import {fit} from "./catalog-media.js";
import {reconstruct,silhouette} from "./visual-hull.js";

// Extend edge texels into the background to avoid white seams from the
// one-cell tolerance in the hull. This does not expand the geometry.
function padTexture(photo,white){
  const n=photo.width,ctx=photo.getContext("2d");
  const pixels=ctx.getImageData(0,0,n,n),d=pixels.data;
  const visited=new Uint8Array(n*n), queue=new Uint32Array(n*n);
  // Ignore antialiased white fringe when choosing colour donors.
  const solid=new Uint8Array(n*n);
  for(let i=0;i<n*n;i++){
    const k=i*4;
    solid[i]=d[k+3]>235 && Math.min(d[k],d[k+1],d[k+2])<white;
  }
  let end=0, head=0;
  for(let i=0;i<n*n;i++){
    if(solid[i] && solid[i-3] && solid[i+3] && solid[i-3*n] && solid[i+3*n]){
      queue[end++]=i;
      visited[i]=1;
    }
  }
  function copy(i,j){
    if(visited[j])return;
    visited[j]=1;
    queue[end++]=j;
    for(let c=0;c<4;c++)d[j*4+c]=d[i*4+c];
  }
  for(let step=0;step<21;step++){
    const limit=end;
    while(head<limit){
      const i=queue[head++];
      if(i%n>0)copy(i,i-1);
      if(i%n<n-1)copy(i,i+1);
      if(i>=n)copy(i,i-n);
      if(i<n*(n-1))copy(i,i+n);
    }
  }
  ctx.putImageData(pixels,0,0);
}

// Project actual photographs onto the rotating surface using the two closest
// capture directions. Work in object coordinates, before centering and scaling.
export async function sculpt(frames,settings,signal) {
  const n=144, views=[], textures=[];
  const small=document.createElement("canvas");
  small.width=small.height=n;
  const ctx=small.getContext("2d",{willReadFrequently:true});
  try{
    // Keep every measured direction. Bound total texture pixels for large sets.
    const count=frames.length;
    const side=Math.min(1024,Math.floor(Math.sqrt(16*1024*1024/count)));
    for(let j=0;j<count;j++){
      signal.throwIfAborted();
      const index=j;
      const image=await createImageBitmap(frames[index].file);
      try{
        fit(ctx,image);
        const mask=silhouette(ctx.getImageData(0,0,n,n).data,n,settings.white);
        const angle=2*Math.PI*index/frames.length;
        views.push({angle,mask});
        const photo=document.createElement("canvas");
        photo.width=photo.height=side;
        fit(photo.getContext("2d"),image);
        padTexture(photo,settings.white);
        const texture=new T.CanvasTexture(photo);
        texture.colorSpace=T.SRGBColorSpace;
        textures.push(texture);
      }finally{image.close();}
    }
    signal.throwIfAborted();
    const {vertices,indices}=reconstruct(views,n);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.BufferAttribute(vertices,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const uniforms={a:{value:null},b:{value:null},axes:{value:new T.Vector4()},blend:{value:0}};
    const material=new T.ShaderMaterial({
      uniforms,side:T.DoubleSide,
      vertexShader:`
        varying vec3 point, norm, localNormal;
        void main(){
          point=position;
          norm=normalMatrix*normal;
          localNormal=normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 point,norm,localNormal;
        uniform sampler2D a,b;
        uniform vec4 axes;
        uniform float blend;
        vec2 projectView(vec2 axis){
          return .5+.5*vec2(dot(point.xz,axis),point.y);
        }
        void main(){
          vec4 x=texture2D(a,projectView(axes.xy)),y=texture2D(b,projectView(axes.zw));
          float t=smoothstep(0.,1.,blend);
          // Prefer the capture looking directly at this surface. At grazing
          // angles an even blend would project lettering over a neighbouring face.
          vec3 n=normalize(localNormal);
          float va=max(.04,dot(n.xz,vec2(-axes.y,axes.x)));
          float vb=max(.04,dot(n.xz,vec2(-axes.w,axes.z)));
          float aWeight=(1.-t)*va*va, bWeight=t*vb*vb;
          vec3 color=mix(x.rgb,y.rgb,bWeight/(aWeight+bWeight));
          if(x.a<.4) color=y.rgb;
          if(y.a<.4) color=x.rgb;
          vec3 N=normalize(norm);
          float light=.88+.16*max(0.,dot(N,normalize(vec3(-.5,.8,1.))));
          gl_FragColor=vec4(color*light,1.);
          #include <colorspace_fragment>
        }`
    });
    const mesh=new T.Mesh(geometry,material);
    function update(angle){
      let i=views.length-1;
      while(i>0 && views[i].angle>angle)i--;
      const k=(i+1)%views.length;
      const first=views[i].angle,last=k===0?Math.PI*2:views[k].angle;
      uniforms.a.value=textures[i];
      uniforms.b.value=textures[k];
      uniforms.axes.value.set(Math.cos(first),Math.sin(first),Math.cos(last),Math.sin(last));
      uniforms.blend.value=(angle-first)/(last-first);
    }
    return {mesh,update,dispose:()=>textures.forEach(t=>t.dispose())};
  }catch(e){textures.forEach(t=>t.dispose());throw e;}
}
