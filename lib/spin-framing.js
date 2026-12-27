export const formats = {
  "1:1": [1080,1080],
  "4:5": [1080,1350],
  "9:16": [1080,1920],
  "16:9": [1920,1080]
};

// Measure after perspective division. A single common scale preserves proportions.
export function projectedBounds(points,m) {
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  for(let i=0;i<points.length;i+=3){
    const x=points[i],y=points[i+1],z=points[i+2];
    const k=1/(m[3]*x+m[7]*y+m[11]*z+m[15]);
    const u=(m[0]*x+m[4]*y+m[8]*z+m[12])*k;
    const v=(m[1]*x+m[5]*y+m[9]*z+m[13])*k;
    left=Math.min(left,u);right=Math.max(right,u);
    bottom=Math.min(bottom,v);top=Math.max(top,v);
  }
  if(!Number.isFinite(left+right+bottom+top))throw Error("Invalid projected bounds");
  return {x:(left+right)/2,y:(top+bottom)/2,w:(right-left)/2,h:(top-bottom)/2};
}

// A circular look-ahead avoids abrupt zoom at diagonal and edge-on views.
// Interpolation is independent of playback order, so scrubbing matches export.
export function framingPath(samples) {
  const n=samples.length;
  const path=samples.map((_,i)=>{
    let extent=0,x=0,y=0,total=0;
    for(let j=-5;j<=5;j++){
      const b=samples[(i+j+n)%n],weight=6-Math.abs(j);
      extent+=weight*Math.max(b.w,b.h);
      x+=weight*b.x;y+=weight*b.y;total+=weight;
    }
    return {extent:extent/total,x:x/total,y:y/total};
  });
  const peak=Math.max(...samples.map(b=>Math.max(b.w,b.h)));
  return (phase,bounds,fill=.89)=>{
    const t=(phase-Math.floor(phase))*n,i=Math.floor(t),f=t-i;
    const mix=key=>path[i][key]*(1-f)+path[(i+1)%n][key]*f;
    const x=mix("x"),y=mix("y");
    // Respect every frame's silhouette and limit zoom on the narrowest shot.
    const span=Math.max(peak*.69,mix("extent"),bounds.w+Math.abs(x-bounds.x),bounds.h+Math.abs(y-bounds.y),1e-6);
    return {x,y,scale:fill/span};
  };
}
