import { pausedUntil } from "./ai-queue.js";

const pacific = new Intl.DateTimeFormat("en-CA", {
  timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"
});
export function quotaDay(now) {
  const parts = Object.fromEntries(pacific.formatToParts(now).map(p=>[p.type,p.value]));
  const day = [parts.year,parts.month,parts.day].join("-");
  const tomorrow = Date.parse(day+"T00:00:00Z")+86400000;
  const summer = tomorrow+7*3600000;
  const reset = pacific.format(summer) === pacific.format(now) ? summer+3600000 : summer;
  return {day,reset};
}

const valid = model => /^gemini-[a-z0-9._-]{1,88}$/i.test(model);
const id = (day,model) => "gemini-meter:"+day+":"+model;
export async function recordGemini(db,model,response,started) {
  if (!valid(model) || !db) return;
  const {day,reset}=quotaDay(started);
  const update={
    $inc:{attempts:1,success:response.ok?1:0,limited:response.status===429?1:0},
    $min:{since:started},$max:{last:started},$set:{expires:new Date(reset+86400000)}
  };
  if(response.status===429){
    const body=await response.clone().json().catch(()=>null);
    const violations=body?.error?.details?.flatMap?.(d=>d.violations||[])||[];
    const daily=violations.find(v=>/requests.*per.?day/i.test(v.quotaId));
    if(daily) {
      update.$max.dailyAt=started;
      const limit=Number(daily.quotaValue);
      if(Number.isSafeInteger(limit)&&limit>0) update.$set.limit=limit;
    }
  }
  await db.collection("limits").updateOne({_id:id(day,model)},update,{upsert:true});
}

// Count each actual provider response, including retries and fallback models.
// Never delay a seller request or consume the original response body.
export function observeGemini(model,response,started){
  const db=globalThis.folioMeterDb || globalThis.folioMongo;
  if(!db || !response) return;
  Promise.resolve(db).then(conn=>recordGemini(conn,model,response,started)).catch(()=>{});
}

export async function quotaStatus(db,admin,env=process.env,now=Date.now()){
  const {day,reset}=quotaDay(now);
  const configured=!!env.GEMINI_API_KEY?.trim();
  const pause=configured?await pausedUntil(db):null;
  const result={day,reset,now,configured,admin,until:pause?.expires?.getTime()||0,daily:pause?.dailyUntil>now};
  if(!admin || !configured) return result;
  const names=[...new Set((env.GEMINI_MODEL||"gemini-3.5-flash-lite,gemini-2.5-flash-lite")
    .split(",").map(m=>m.trim()).filter(valid))];
  result.models=await Promise.all(names.map(async model=>{
    const doc=await db.collection("limits").findOne({_id:id(day,model)});
    return {model,success:doc?.success||0,attempts:doc?.attempts||0,limited:doc?.limited||0,
      limit:doc?.limit||null,exhausted:!!doc?.dailyAt,since:doc?.since||null};
  }));
  return result;
}
