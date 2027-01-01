import test from "node:test";
import assert from "node:assert/strict";
import {quotaDay,quotaStatus,recordGemini} from "../lib/gemini-meter.js";

test("Pacific day boundary changes on DST Sundays",()=>{
  for(const [input,reset] of [
    ["2027-01-01T07:59Z","2027-01-01T08:00Z"],["2027-01-01T08:00Z","2027-01-02T08:00Z"],
    ["2027-03-14T09:00Z","2027-03-15T07:00Z"],["2027-11-07T08:00Z","2027-11-08T08:00Z"]])
    assert.equal(quotaDay(Date.parse(input)).reset,Date.parse(reset));
});
test("provider usage is per model, shared, and excludes response content",async()=>{
 const now=Date.now(),model="gemini-test",env={GEMINI_API_KEY:"private",GEMINI_MODEL:model};
 let row={};
 const db={collection:()=>({updateOne:async(q,u)=>{
  for(const k in u.$inc)row[k]=(row[k]||0)+u.$inc[k];
  Object.assign(row,u.$set,u.$max);
 },findOne:async q=>q._id.startsWith("gemini-meter:")?row:null})};
 await recordGemini(db,model,new Response("private"),now);
 const r=Response.json({error:{details:[{violations:[{quotaId:"GenerateRequestsPerDayPerProjectPerModel",quotaValue:"100"}]}]}},{status:429});
 await recordGemini(db,model,r,now);
 assert.ok((await r.json()).error);
 const admin=await quotaStatus(db,true,env,now);
 assert.equal(admin.models[0].success,1);
 assert.equal(admin.models[0].attempts,2);
 assert.equal(admin.models[0].limit,100);
 assert.equal(admin.models[0].exhausted,true);
 assert.ok(!JSON.stringify(admin).includes("private"));
 assert.equal((await quotaStatus(db,false,env,now)).models,undefined);
});
