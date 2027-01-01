import test from "node:test";
import assert from "node:assert/strict";
import { diagnostic, uploadTrace } from "../lib/request-diagnostics.js";
import { readLogs, recordLog } from "../lib/application-logs.js";

const base = { action:"bulk-upload", elapsed:481, length:1200, stage:"read multipart data",
  trace:"0123456789ab.1", err: new Error("aborted") };
test("aborts preserve upload context without guessing a client cancellation", () => {
  const d = diagnostic(base);
  assert.equal(d.code,"interrupted");
  assert.match(d.message,/aborted api=bulk-upload op=bulk-upload stage=read_multipart_data ms=481 disconnected=false upload=0123456789ab.1 bytes=1200/);
  assert.match(diagnostic({...base, disconnected:true}).message,/request disconnected/);
  assert.equal(diagnostic({...base, err:{cause:{code:"ECONNRESET"}}}).code,"interrupted");
});
test("separate timeout and storage failure even if browser disconnected", () => {
  const params = {...base,stage:"photo storage",disconnected:true};
  assert.equal(diagnostic({...params,err:{cause:{code:"ETIMEDOUT"}}}).code,"requestTimeout");
  assert.equal(diagnostic({...params,err:{name:"MongoError"}}).code,"error");
});
test("no raw exception, arbitrary params or personal information", () => {
  const headers = new Headers({"x-upload-trace":"private@example.com"});
  assert.equal(uploadTrace(headers),"");
  headers.set("x-upload-trace",base.trace);
  assert.equal(uploadTrace(headers),base.trace);
  const d = diagnostic({...base,action:"private",op:"private",stage:"private",err:new Error("private")});
  assert.doesNotMatch(JSON.stringify(d),/private/);
  assert.match(diagnostic({...base,action:"bulk",op:"rewrite",trace:""}).message,/api=bulk op=rewrite/);
});
test("shop events link a retry to the interruption",async t=>{
  const old = process.env.APPLICATION_LOGS_ENABLED;
  t.after(()=>{if(old===undefined)delete process.env.APPLICATION_LOGS_ENABLED;else process.env.APPLICATION_LOGS_ENABLED=old});
  process.env.APPLICATION_LOGS_ENABLED="true";
  const entries=[];
  const db={collection:()=>({updateOne:async(q,u)=>entries.push(...u.$push.entries.$each),findOne:async()=>({entries})})};
  const scope={owner:"a",shop:1};
  const d=diagnostic(base);
  await recordLog(db,scope,"main",d.code,"warning",481,d.detail);
  await recordLog(db,scope,"main","retrySaved","info",1400,"0123456789ab.2");
  const {main}=await readLogs(db,scope);
  assert.equal(main.length,2);
  assert.match(main[1].detail,/0123456789ab.1/);
  assert.equal(main[0].detail,"0123456789ab.2");
});
