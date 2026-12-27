// Orthographic visual hull. Each mask is a level, registered turntable view.
// Carve a common volume, then connect boundary cells with surface nets.
export function reconstruct(views, n=144) {
  const area=n*n, volume=new Uint8Array(area*n), mid=(n-1)/2;
  const columns=views.map(({angle,mask})=>{
    const c=Math.cos(angle),s=Math.sin(angle), col=new Int16Array(area);
    for(let z=0;z<n;z++)for(let x=0;x<n;x++){
      const u=Math.round(mid+(x-mid)*c+(z-mid)*s);
      col[z*n+x]=u<0||u>=n?-1:u;
    }
    return {mask,col};
  });
  let occupied=0;
  for(let z=1;z<n-1;z++)for(let x=1;x<n-1;x++){
    const u=columns.map(v=>v.col[z*n+x]);
    if(u.includes(-1))continue;
    for(let y=1;y<n-1;y++){
      let valid=true;
      for(let k=0;k<u.length;k++){
        if(!columns[k].mask[y*n+u[k]]){valid=false;break;}
      }
      if(valid){volume[z*area+y*n+x]=1;occupied++;}
    }
  }
  occupied=keepProduct(volume,n,occupied);
  if(occupied<area*.06)throw Error("alignment");
  const positions=[],indices=[],ids=new Int32Array(volume.length);
  const corners=[0,1,n,n+1,area,area+1,area+n,area+n+1];
  const steps=[1,n,area];
  for(let z=0;z<n-1;z++)for(let y=0;y<n-1;y++)for(let x=0;x<n-1;x++){
    const i=z*area+y*n+x;
    let bits=0;
    for(let j=0;j<8;j++)bits|=volume[i+corners[j]]<<j;
    if(bits===0||bits===255)continue;
    const id=positions.length/3;
    ids[i]=id;
    let sx=0,sy=0,sz=0,hits=0;
    for(let j=0;j<8;j++)for(let a=0;a<3;a++){
      const axis=1<<a;
      if((j&axis)||volume[i+corners[j]]===volume[i+corners[j+axis]])continue;
      sx+=(j&1)+(a===0?.5:0);
      sy+=((j>>1)&1)+(a===1?.5:0);
      sz+=((j>>2)&1)+(a===2?.5:0);
      hits++;
    }
    positions.push((x+sx/hits-mid)/mid,(mid-y-sy/hits)/mid,(z+sz/hits-mid)/mid);
    for(let a=0;a<3;a++){
      if(volume[i]===volume[i+steps[a]])continue;
      const b=steps[(a+1)%3],c=steps[(a+2)%3];
      const p=ids[i-b],q=ids[i-b-c],r=ids[i-c];
      if(volume[i])indices.push(id,r,q,id,q,p);
      else indices.push(id,p,q,id,q,r);
    }
  }
  // Paired smoothing passes reduce voxel stair steps without closing holes.
  const vertices=new Float32Array(positions), sums=new Float32Array(vertices.length);
  const degree=new Uint16Array(vertices.length/3);
  for(const k of indices)degree[k]++;
  for(const weight of [.55,-.48,.55,-.48,.55]){
    sums.fill(0);
    for(let i=0;i<indices.length;i++){
      const p=indices[i]*3,q=indices[i%3===2?i-2:i+1]*3;
      for(let k=0;k<3;k++)sums[p+k]+=vertices[q+k];
    }
    for(let i=0;i<vertices.length;i++)vertices[i]+=weight*(sums[i]/(degree[Math.floor(i/3)]||1)-vertices[i]);
  }
  return {vertices,indices,occupied};
}

export function silhouette(pixels,n,white) {
  const mask=new Uint8Array(n*n);
  let count=0, border=0;
  for(let i=0;i<mask.length;i++){
    const j=4*i;
    if(pixels[j+3]<110 || Math.min(pixels[j],pixels[j+1],pixels[j+2])>=white)continue;
    count++;
    if(i%n<2||i%n>=n-2||i<2*n||i>=n*(n-2))border++;
    mask[i]=1;
  }
  if(count<n*n*.003 || border>n*.2 || count>n*n*.88)throw Error("background");
  // Allow a small registration error across views.
  const out=mask.slice();
  for(let i=n+1;i<mask.length-n-1;i++)if(mask[i])out[i-1]=out[i+1]=out[i-n]=out[i+n]=1;
  return out;
}

// Silhouette intersections can leave empty-space islands even when each
// source view was clean. Prune them before surface nets generates triangles.
// The carve loop leaves a one-voxel empty border on all six faces.
function keepProduct(volume,n,occupied){
  const cells=new Int32Array(occupied),plane=n*n,parts=[];
  const offsets=[-1,1,-n,n,-plane,plane];
  let end=0;
  for(let i=0;i<volume.length;i++){
    if(volume[i]!==1)continue;
    const start=end;
    cells[end++]=i;
    volume[i]=2;
    for(let k=start;k<end;k++){
      for(const d of offsets){
        const next=cells[k]+d;
        if(volume[next]===1){
          volume[next]=2;
          cells[end++]=next;
        }
      }
    }
    if(end-start>=8)parts.push({start,end,size:end-start});
  }
  parts.sort((a,b)=>b.size-a.size);
  if(!parts.length)throw Error("alignment");
  volume.fill(0);
  let kept=0;
  for(const part of parts.slice(0,2)){
    if(part.size<parts[0].size*.45)break;
    for(let k=part.start;k<part.end;k++)volume[cells[k]]=1;
    kept+=part.size;
  }
  return kept;
}
