import test from "node:test";
import assert from "node:assert/strict";
import {inspectRing,ringFit,settingFit,measureSetting} from "../lib/ring-fit.js";

function view(kind){
  const w=320,h=400, pixels=new Uint8ClampedArray(w*h*4).fill(255);
  function rect(x,y,width,height,color){
    for(let i=y;i<y+height;i++)for(let j=x;j<x+width;j++)pixels.set(color,4*(i*w+j));
  }
  const stone=[47,172,168],gold=[226,183,125];
  if(kind==="side"){
    rect(82,190,15,108,gold);
    rect(225,190,15,108,gold);
    rect(115,145,90,19,stone);
  }else{
    rect(48,190,224,20,gold);
    rect(122,130,76,130,stone);
    if(kind==="hand")rect(0,0,101,400,[205,122,93]);
  }
  return {measurement:inspectRing(pixels,w,h)};
}
test("finds face and profile independent of filename order and ignores hand photo",()=>{
  const result=ringFit([view("side"),view("hand"),view("front")]);
  assert.equal(result.front.index,2);
  assert.equal(result.side.index,0);
  assert.ok(result.length>result.width);
  assert.equal(view("hand").measurement,null);
});
test("does not fit the preset without both a face and a band profile",()=>{
  assert.equal(ringFit([]),null);
  assert.equal(ringFit([view("front"),view("front")]),null);
  assert.equal(ringFit([view("side"),{}]),null);
});

test("estimated mode uses a centred face and upgrades to measured band when a side is added",()=>{
  const front=view("front");
  const estimate=ringFit([front],true);
  assert.equal(estimate.side,undefined);
  assert.ok(estimate.width>0 && estimate.shank>0);
  assert.equal(ringFit([front,view("side")],true).side.index,1);
  assert.equal(ringFit([{measurement:{...front.measurement,score:.55}}],true),null);
  assert.equal(ringFit([view("hand")],true),null);
});

test("separates a face-on setting from two shoulders and rejects a detached box",()=>{
  const mask=new Uint8Array(100*100);
  for(let y=30;y<70;y++)for(let x=10;x<90;x++)
    if((x>=35&&x<65) || (y>=46&&y<54))mask[y*100+x]=1;
  const shape={mask,left:10,right:89,width:80,height:40};
  const guide={category:"ring",settingBox:[350,300,650,700],bandPercent:9};
  const fit=settingFit(shape,100,100,guide);
  assert.equal(fit.diameter,80);
  assert.equal(fit.band,.09);
  assert.equal(fit.mask[5050],1);
  assert.equal(fit.mask[5015],0);
  assert.equal(mask[5015],1);
  assert.equal(settingFit(shape,100,100,{...guide,settingBox:[0,0,200,300]}),null);
  assert.equal(settingFit(shape,100,100,{...guide,category:"earrings"}),null);
  assert.equal(settingFit(shape,100,100,null),null);
});

test("three-quarter ring accepts a single slim shoulder but rejects a wide slab",()=>{
  const mask=new Uint8Array(100*100);
  for(let y=30;y<70;y++)for(let x=10;x<90;x++)
    if(x>=53 || (y>=46&&y<54))mask[y*100+x]=1;
  const shape={mask,left:10,right:89,width:80,height:40};
  const guide={category:"ring",settingBox:[530,300,900,700]};
  assert.ok(settingFit(shape,100,100,guide).diameter>80);
  mask.fill(1);
  assert.equal(settingFit(shape,100,100,guide),null);
});

test("local ring measurements recover the actual crown and leave open loops intact",()=>{
  const shape={left:10,right:89,top:30,bottom:69,width:80,height:40,mask:new Uint8Array(10000)};
  for(let i=0;i<10000;i++){
    const x=i%100,y=Math.floor(i/100);
    shape.mask[i]=x>=10 && x<90 && y>=30 && y<70 && ((x>=35&&x<65)||(y>=46&&y<54));
  }
  const guide=measureSetting(shape,100,100);
  assert.deepEqual(guide.settingBox,[350,300,650,700]);
  assert.equal(guide.bandPercent,10);
  assert.ok(settingFit(shape,100,100,guide));
  for(let i=0;i<10000;i++){
    const x=i%100,y=Math.floor(i/100);
    shape.mask[i]=Math.abs(Math.hypot((x-50)/36,(y-50)/18)-1)<.1;
  }
  assert.equal(measureSetting(shape,100,100),null);
});
