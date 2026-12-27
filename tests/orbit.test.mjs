import test from "node:test";
import assert from "node:assert/strict";
import {reconstruct,silhouette} from "../lib/visual-hull.js";
import {track} from "../lib/orbit.js";

test("camera closes its orbit continuously without changing the geometry",()=>{
  const settings={cinematic:true,travel:90,elevation:10,focus:18};
  const a=track(0,settings),b=track(1,settings);
  assert.equal(b.angle,Math.PI*2);
  for(const k of ["focus","distance","pitch","zoom"])assert.equal(a[k],b[k]);
  assert.ok(track(.5,settings).distance<a.distance);
  for(let i=0;i<180;i++)assert.ok(track((i+1)/180,settings).angle>track(i/180,settings).angle);
});
test("multiple views carve a closed thin object with an opening",()=>{
  const n=40;
  const front=Uint8Array.from({length:n*n},(_,i)=>Math.abs(Math.hypot(i%n-20,Math.floor(i/n)-20)-12)<3);
  const side=Uint8Array.from({length:n*n},(_,i)=>Math.abs(i%n-20)<3);
  const {indices,vertices,occupied}=reconstruct([{mask:front,angle:0},{mask:side,angle:Math.PI/2}],n);
  assert.ok(occupied>100 && indices.length>100);
  assert.ok(vertices.every(Number.isFinite));
  assert.ok(indices.every(i=>i>=0 && i<vertices.length/3));
  for(let i=0;i<vertices.length;i+=3){
    assert.ok(Math.abs(vertices[i+2])<.2);
    assert.ok(Math.hypot(vertices[i],vertices[i+1])>.3);
  }
  assert.throws(()=>reconstruct([{mask:new Uint8Array(n*n),angle:0}],n),/alignment/);
});
test("blank and unisolated product frames are rejected",()=>{
  for(const color of [255,110])assert.throws(()=>silhouette(new Uint8Array(48*48*4).fill(color),48,239),/background/);
});

test("a detached silhouette above a solid product cannot produce floating triangles",()=>{
  const n=44;
  const views=noisy=>[0,Math.PI/2].map(angle=>({angle,mask:Uint8Array.from({length:n*n},(_,i)=>{
    const x=i%n,y=Math.floor(i/n);
    return (x>=12&&x<32&&y>=18&&y<38) || (noisy&&x>=20&&x<24&&y>=4&&y<8);
  })}));
  assert.deepEqual(reconstruct(views(true),n),reconstruct(views(false),n));
});
