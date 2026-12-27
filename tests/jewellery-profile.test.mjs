import test from "node:test";
import assert from "node:assert/strict";
import { outline, distanceField, suggest, profilePoint, profiles, profileFromName } from "../lib/jewellery-profile.js";

function shape(fn,alpha=false){
  const data=new Uint8ClampedArray(100*100*4).fill(alpha?0:255);
  for(let y=0;y<100;y++)for(let x=0;x<100;x++)if(fn(x,y))data.set([184,139,89,255],4*(y*100+x));
  return outline(data,100,100);
}
test("preserves ring holes and separates paired earrings on transparent backgrounds",()=>{
  const hoop=shape((x,y)=>Math.abs(Math.hypot(x-50,y-50)-30)<6);
  assert.equal(hoop.category,"ring");
  const distance=distanceField(hoop.mask,100,100);
  assert.equal(distance[5050],0);
  assert.ok(distance[5080]>4);
  assert.equal(shape((x,y)=>Math.hypot(x-25,y-50)<14||Math.hypot(x-75,y-50)<14,true).category,"earrings");
});
test("recognizes long chain, oval bracelet and solid pendant silhouettes",()=>{
  assert.equal(shape((x,y)=>Math.abs(Math.hypot((x-50)/20,(y-50)/37)-1)<.1).category,"necklace");
  assert.equal(shape((x,y)=>Math.abs(Math.hypot((x-50)/39,(y-50)/20)-1)<.14).category,"bracelet");
  assert.equal(shape((x,y)=>Math.hypot(x-50,y-50)<28).category,"pendant");
  assert.throws(()=>shape(()=>false),/outline/);
});
test("names override ambiguous outlines and front, back and side have distinct roles",()=>{
  const frame=(id,name,width)=>({id,file:{name},outline:{width,height:100,category:"ring",coverage:width/100}});
  assert.equal(profileFromName("earring-02.png"),"earrings");
  assert.equal(profileFromName("spring.png"),undefined);
  assert.deepEqual(suggest([frame(1,"bracelet-back.png",90),frame(2,"side.png",11),frame(3,"front.png",80)]),
    {category:"bracelet",face:3,rear:1,thickness:11});
  assert.equal(suggest([{id:1,file:{name:"bad.jpg"}}]),null);
});
test("each profile has finite, distinct depth and curvature",()=>{
  const results=Object.keys(profiles).map(k=>profilePoint(k,.7,.1,.42,.12,.75));
  assert.equal(new Set(results.map(v=>v.join(","))).size,5);
  assert.ok(results.every(([mid,z])=>Number.isFinite(mid)&&z>0));
});

test("recovers a gold hoop against a shaded studio background without filling the opening",()=>{
  const pixels=new Uint8ClampedArray(100*100*4);
  for(let y=0;y<100;y++)for(let x=0;x<100;x++){
    const grey=180+Math.floor(y*.72);
    const band=Math.abs(Math.hypot(x-50,y-50)-30)<5;
    pixels.set(band?[220,181,125,255]:[grey,grey,grey,255],4*(100*y+x));
  }
  const hoop=outline(pixels,100,100);
  assert.equal(hoop.category,"ring");
  assert.equal(hoop.mask[5050],0);
  assert.equal(hoop.mask[5080],1);
  assert.equal(hoop.mask[0],0);
});

test("stray pieces above the item do not become geometry or enlarge the camera bounds",()=>{
  for(const alpha of [true,false]){
    const product=(x,y)=>Math.hypot(x-50,y-72)<19;
    const specks=(x,y)=>[8,18,28,38].some(row=>Math.abs(y-row)<2 && Math.abs(x-50)<6);
    const clean=shape(product,alpha);
    const noisy=shape((x,y)=>product(x,y)||specks(x,y),alpha);
    assert.deepEqual(noisy,clean);
  }
});
test("matching earrings survive stray highlights without filling either opening",()=>{
  const item=shape((x,y)=>[25,75].some(cx=>Math.abs(Math.hypot(x-cx,y-60)-16)<3) ||
    (x>40 && x<49 && y>6 && y<13));
  assert.equal(item.category,"earrings");
  assert.equal(item.mask[1044],0);
  for(const cx of [25,75]){
    assert.equal(item.mask[6000+cx],0);
    assert.equal(item.mask[6000+cx+16],1);
  }
});
test("a one-pixel light streak does not break an opaque band in two",()=>{
  const item=shape((x,y)=>x>12 && x<88 && y>45 && y<55 && x!==50);
  assert.equal(item.mask[5050],1);
  assert.equal(item.width,75);
});

test("reject an ambiguous broken chain rather than rendering an isolated bead",()=>{
  assert.throws(()=>shape((x,y)=>[15,32,49,66,83].some(cx=>Math.hypot(x-cx,y-50)<6),true),/outline/);
});

test("all five profile outlines and camera bounds ignore detached background patches",()=>{
  const items={
    ring:(x,y)=>Math.abs(Math.hypot(x-50,y-60)-24)<4,
    earrings:(x,y)=>[26,74].some(cx=>Math.hypot(x-cx,y-60)<13),
    pendant:(x,y)=>Math.hypot(x-50,y-60)<22,
    necklace:(x,y)=>Math.abs(Math.hypot((x-50)/18,(y-58)/32)-1)<.08,
    bracelet:(x,y)=>Math.abs(Math.hypot((x-50)/35,(y-60)/20)-1)<.12
  };
  for(const [name,item] of Object.entries(items)){
    const clean=shape(item);
    assert.equal(clean.category,name);
    const dirty=shape((x,y)=>item(x,y)||(x>=30&&x<41&&y>=6&&y<9));
    assert.deepEqual(dirty,clean);
  }
});
