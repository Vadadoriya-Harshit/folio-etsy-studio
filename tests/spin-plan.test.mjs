import test from "node:test";
import assert from "node:assert/strict";
import {signature,similarity,plan} from "../lib/spin-plan.js";

function shape(w,h,on){
  const mask=new Uint8Array(w*h);let l=w,r=0,t=h,b=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(on(x,y)){mask[y*w+x]=1;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
  return {mask,stride:w,left:l,top:t,width:r-l+1,height:b-t+1};
}
const lopsided=(x,y)=>y>20&&y<180&&x>20&&x<40+y*.6;
const frame=(id,name,s,extra={})=>({id,file:{name},sig:signature(s),outline:{category:"pendant",coverage:.3},...extra});

test("a mirrored silhouette is picked as the back photo",()=>{
  const a=shape(200,200,lopsided),b=shape(200,200,(x,y)=>lopsided(199-x,y));
  assert.ok(similarity(signature(a),signature(b),true)>.9);
  const p=plan([frame(1,"a.jpg",a),frame(2,"b.jpg",b)]);
  assert.equal(p.mode,"jewellery");assert.equal(p.face,1);assert.equal(p.rear,2);
});
test("a duplicate view is reported and not used",()=>{
  const a=shape(200,200,lopsided);
  const p=plan([frame(1,"a.jpg",a),frame(2,"b.jpg",a)]);
  assert.equal(p.rear,0);assert.ok(p.notes.some(n=>/same view/.test(n)));
});
test("file names win, and a single photo says what is missing",()=>{
  const a=shape(200,200,lopsided);
  const p=plan([frame(1,"front.jpg",a),frame(2,"back.jpg",shape(200,200,(x,y)=>x>30&&x<170&&y>30&&y<170))]);
  assert.equal(p.rear,2);
  const one=plan([frame(1,"x.jpg",a)]);
  assert.ok(one.missing.length>=2);
});
test("hoop photo selects the profile builder and a full turn selects hull",()=>{
  const a=shape(200,200,lopsided);
  assert.equal(plan([frame(1,"x.jpg",a,{hoop:true})]).mode,"profile");
  assert.equal(plan([frame(1,"x.jpg",a)],{fullTurn:true}).mode,"hull");
});

test("a photo with no usable outline or a poor score gets the Showcase, never a broken 3D", () => {
  const a = shape(200, 200, lopsided);
  assert.equal(plan([frame(1, "x.jpg", a, { outline: undefined })]).mode, "showcase");
  assert.equal(plan([frame(1, "x.jpg", a, { quality: { level: "poor" } })]).mode, "showcase");
  assert.equal(plan([frame(1, "x.jpg", a, { quality: { level: "good" } })]).mode, "jewellery");
});

test("a busy background or a cut-out that fills the frame falls back to the Showcase", () => {
  const a = shape(200, 200, lopsided);
  assert.equal(plan([frame(1, "x.jpg", a, { quality: { level: "fair", facts: { busy: true } } })]).mode, "showcase");
  assert.equal(plan([frame(1, "x.jpg", a, { outline: { category: "ring", coverage: .8 }, quality: { level: "good", facts: {} } })]).mode, "showcase");
});

test("a solid rectangle cut-out is a failed segmentation, so the Showcase is used", () => {
  const a = shape(200, 200, lopsided);
  assert.equal(plan([frame(1, "x.jpg", a, { outline: { category: "pendant", coverage: .45, fill: .8 }, quality: { level: "good", facts: {} } })]).mode, "showcase");
  assert.equal(plan([frame(1, "x.jpg", a, { outline: { category: "pendant", coverage: .3, fill: .6 }, quality: { level: "good", facts: {} } })]).mode, "jewellery");
});
