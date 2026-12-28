import test from "node:test";
import assert from "node:assert/strict";
import {detectHoop} from "../lib/hoop.js";

function shape(w,h,paint){
  const mask=new Uint8Array(w*h);
  let l=w,r=0,t=h,b=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(paint(x,y)){
    mask[y*w+x]=1;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
  }
  return {mask,left:l,right:r,top:t,bottom:b,width:r-l+1,height:b-t+1};
}
const ring=(cx,cy,inner,outer)=>(x,y)=>{const d=Math.hypot(x-cx,y-cy);return d>=inner&&d<=outer;};

test("finds the opening of a ring seen through the band, with a setting on top",()=>{
  const band=ring(200,330,110,150);
  const s=shape(400,500,(x,y)=>band(x,y)||(y>40&&y<200&&Math.abs(x-200)<90));
  const found=detectHoop(s,400,500);
  assert.ok(found);
  assert.ok(Math.abs(found.hx-200)<2 && Math.abs(found.hy-330)<2);
  assert.ok(Math.abs(found.rx-110)<3);
  assert.ok(found.ty>30 && found.ty<50);
});
test("a plain band without a setting also counts",()=>{
  const s=shape(400,400,ring(200,200,120,165));
  assert.ok(detectHoop(s,400,400));
});
test("rejects a flat solid shape",()=>{
  assert.equal(detectHoop(shape(300,300,(x,y)=>Math.hypot(x-150,y-150)<120),300,300),null);
});
test("rejects a thin chain loop and an open hoop",()=>{
  assert.equal(detectHoop(shape(400,400,ring(200,200,150,153)),400,400),null);
  const open=ring(200,200,110,150);
  assert.equal(detectHoop(shape(400,400,(x,y)=>open(x,y)&&!(y<200&&Math.abs(x-200)<20)),400,400),null);
});
