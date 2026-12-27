import {test} from "node:test";
import assert from "node:assert/strict";
import {formats,projectedBounds,framingPath} from "../lib/spin-framing.js";

test("measures the post-perspective outline, including off-centre points",()=>{
  const matrix=[1,0,0,0, 0,1,0,0, 0,0,1,1, 0,0,0,1];
  assert.deepEqual(projectedBounds([-1,-1,0, 4,6,1],matrix),{x:.5,y:1,w:1.5,h:2});
});
for(const [ratio,[width,height]] of Object.entries(formats)){
  test("whole rotation stays within frame at "+ratio,()=>{
    function bounds(t){
      const a=2*Math.PI*t;
      return {x:.22*Math.sin(a),y:.35*Math.cos(a),w:(.12+.8*Math.abs(Math.sin(a)))*height/width,h:.4+.33*Math.cos(a)**2};
    }
    const fit=framingPath(Array.from({length:48},(_,i)=>bounds(i/48)));
    assert.deepEqual(fit(0,bounds(0)),fit(1,bounds(0)));
    for(let i=0;i<450;i++){
      const t=i/450,b=bounds(t),f=fit(t,b);
      assert.ok((Math.abs(b.x-f.x)+b.w)*f.scale<.9);
      assert.ok((Math.abs(b.y-f.y)+b.h)*f.scale+.025<.92);
    }
  });
}
