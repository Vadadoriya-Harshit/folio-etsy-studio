import test from "node:test";
import assert from "node:assert/strict";
import { measure } from "../lib/product-shape.js";

function sample(pixel) {
  const data = new Uint8Array(100*100*4).fill(255);
  for(let y=0;y<100;y++) for(let x=0;x<100;x++) {
    const rgb=pixel(x,y);
    if(rgb) data.set(rgb,4*(y*100+x));
  }
  return measure(data,100).settings;
}

test("upright ring with contrasting crown produces band and gem estimates",()=>{
  const result=sample((x,y)=>{
    if(y>=4 && y<22 && x>=33 && x<67) return [15,123,90];
    const r=Math.hypot(x-50,y-55);
    if(r<=40 && r>=32) return [200,145,40];
  });
  assert.equal(result.shape,"ring");
  assert.equal(result.metal,"#c89128");
  assert.equal(result.stone,"#0f7b5a");
  assert.ok(result.jewel>30 && result.jewel<50);
});
test("plain bands do not get stones, solid products use the photo profile",()=>{
  assert.equal(sample((x,y)=>Math.abs(Math.hypot(x-50,y-50)-35)<4?[190,170,55]:null).jewel,0);
  assert.equal(sample((x,y)=>Math.hypot(x-50,y-50)<40?[100,120,140]:null).shape,"surface");
  assert.throws(()=>sample(()=>null),/matte/);
});
