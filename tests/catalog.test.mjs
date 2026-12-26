import test from "node:test";
import assert from "node:assert/strict";
import { clearBorder, fit } from "../lib/catalog-media.js";
import { position } from "../lib/catalog-render.js";

test("white edge removal crosses transparent padding but keeps enclosed jewellery highlights",()=>{
  const rgba=new Uint8ClampedArray(7*7*4).fill(255);
  const offset=(x,y)=>4*(y*7+x);
  for(let y=0;y<7;y++)for(let x=0;x<7;x++){
    const edge=Math.max(Math.abs(x-3),Math.abs(y-3));
    if(edge===3) rgba[offset(x,y)+3]=0;
    if(edge===1) rgba[offset(x,y)]=100;
  }
  clearBorder(rgba,7);
  assert.equal(rgba[offset(1,1)+3],0);
  assert.equal(rgba[offset(2,2)+3],255);
  assert.equal(rgba[offset(3,3)+3],255);
});
test("default fit keeps original proportions and centres portrait footage",()=>{
  const source={videoWidth:540,videoHeight:1080};
  const ctx={canvas:{width:1080},clearRect(){},drawImage(...args){assert.deepEqual(args,[source,270,0,540,1080]);}};
  fit(ctx,source);
});
test("partial turns return to the first genuine view and stay within the sequence",()=>{
  assert.equal(position("sweep",4,0.5),3);
  assert.equal(position("sweep",4,1),0);
  for(const t of [0.1,0.28,0.4])assert.equal(position("sweep",4,t),position("sweep",4,1-t));
});
test("photo playback selects original frames and never substitutes another product",()=>{
  for(let i=0;i<90;i++){
    assert.equal(position("original",3,i/90),Math.floor(i/30));
    assert.equal(position("detail",1,i/90),0);
  }
});
