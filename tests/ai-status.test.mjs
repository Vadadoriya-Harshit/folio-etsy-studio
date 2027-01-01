import test from "node:test";
import assert from "node:assert/strict";
import { productStatus, readAIStatus } from "../lib/ai-status.js";

test("rewrites and kept drafts do not inflate the generated count", () => {
  const status = r => productStatus({ai:true,...r},1000).status;
  assert.equal(status({state:"waiting"}),"Waiting");
  assert.equal(status({state:"waiting",retryAt:new Date(1100)}),"Retry");
  assert.equal(status({state:"writing",expires:new Date(900)}),"Retry");
  assert.equal(status({state:"writing",expires:new Date(1100)}),"Writing");
  assert.equal(status({aiOutcome:"kept"}),"Original text");
  assert.equal(status({aiOutcome:"failed"}),"AI failed");
  assert.equal(status({state:"failed",aiOutcome:"generated"}),"AI draft");
  assert.equal(status({state:"draft",ai:false}),"No AI record");
  assert.equal(status({state:"failed",ai:false}),"Other failure");
});
test("tags checked independently of AI success", () => {
  for (const tags of ["", "one,two", "one,two,ONE", "one,two,"+"x".repeat(21),Array.from({length:14},(_,i)=>i).join(",")])
    assert.equal(productStatus({d:{tags}},0).tagsOK,false);
  assert.equal(productStatus({d:{tags:"a, b, c"}},0).tagsOK,true);
});
test("read-only report scopes both reads, projects no media and exposes no secrets", async()=>{
  const scope = {owner:"a",shop:"s"};
  let reads=0;
  const db={collection(n){
    if(n==="limits") return {findOne:async()=>({expires:new Date(Date.now()+100000),dailyUntil:new Date(Date.now()+90000)})};
    assert.equal(n,"bulk");
    return {
      aggregate(p){assert.deepEqual(p[0].$match,scope);return {toArray:async()=>[{_id:"latest"}]};},
      find(q,{projection}){
        reads++;
        assert.deepEqual(q,{...scope,batch:"latest"});
        for(const k of ["video","keys","lease","pdf","owner"]) assert.ok(!projection[k]);
        return {sort:()=>({toArray:async()=> Array.from({length:100},(_,i)=>({_id:i,state:"draft",ai:i<80,lease:"secret",message:"secret"}))})};
      }
    };
  }};
  const r=await readAIStatus(db,scope);
  assert.equal(r.rows.length,100);
  assert.equal(r.rows.filter(row=>row.status==="AI draft").length,80);
  assert.ok(r.pause.daily);
  assert.ok(!JSON.stringify(r).includes("secret"));
  assert.deepEqual((await readAIStatus(db,scope,"other")).rows,[]);
  await assert.rejects(readAIStatus(db,scope,{$ne:null}));
  assert.equal(reads,1);
});
