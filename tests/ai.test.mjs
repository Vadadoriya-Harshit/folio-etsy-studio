import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
process.env.GEMINI_API_KEY = "mock";
process.env.GEMINI_GAP_MS = "0";
process.env.GEMINI_MODEL = "m1,m2";
const { generate, resetAiSpeed, nameFolder } = await import("../lib/services.js");
const { empty } = await import("../lib/batch.js");
const photo = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#888" } }).jpeg().toBuffer();
const row = { d: { ...empty, name: "Oval Ring 6-7gm", facts: "Silver and moissanite ring, 6-7 g", materials: "silver, moissanite" } };
const reply = (o) => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] });
const good = { title: "Oval Silver Ring With Moissanite, Dainty Promise Ring for Her, Gift Idea", description: "An oval ring with a clear centre stone and a slim band. Sits low on the finger for daily wear.", tags: ["oval ring", "Moissanite Ring!", "promise ring", "gift for her"], category: "Rings" };
test("rejected and failed answers are retried until one is safe", async () => {
  resetAiSpeed();
  const bodies = [];
  const answers = [
    () => new Response("busy", { status: 503 }),
    () => new Response("busy", { status: 503 }),
    () => reply({ ...good, description: "A stunning ring by Tiffany with a clear centre stone and slim band." }),
    () => reply(good),
  ];
  globalThis.fetch = async (u, init) => {
    bodies.push(init.body);
    return answers.shift()();
  };
  const out = await generate(row, [photo], true);
  const tags = out.tags.split(", ");
  assert.equal(tags.length, 13);
  assert.ok(tags.includes("moissanite ring"), "punctuation removed");
  assert.ok(tags.every((t) => t.length <= 20));
  assert.ok(bodies.at(-1).includes("rejected"), "reason was sent back to Gemini");
});
test("a wrong key stops straight away", async () => {
  resetAiSpeed();
  let n = 0;
  globalThis.fetch = async () => (n++, new Response("no", { status: 403 }));
  await assert.rejects(generate(row, [photo], true), /HTTP 403/);
  assert.ok(n <= 2);
});

test("a short 429 is waited out, a daily 429 is handed to the scheduler", async () => {
  resetAiSpeed();
  let n = 0;
  globalThis.fetch = async () => {
    n++;
    if (n <= 2) return new Response(JSON.stringify({ error: { details: [{ retryDelay: "1s" }] } }), { status: 429 });
    return reply(good);
  };
  assert.equal((await generate(row, [photo], true)).tags.split(", ").length, 13);
  resetAiSpeed();
  globalThis.fetch = async () => new Response('{"error":{"message":"Quota exceeded ... PerDay"}}', { status: 429 });
  await assert.rejects(generate(row, [photo], true), (e) => e.daily === true && e.retryAfter === 3600);
});

test("thinking is kept light per model, and a 400 about it is retried without it", async () => {
  resetAiSpeed();
  process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
  const sent = [];
  let first = true;
  globalThis.fetch = async (u, init) => {
    const cfg = JSON.parse(init.body).generationConfig;
    sent.push(cfg);
    if (first) {
      first = false;
      return new Response("bad thinking level", { status: 400 });
    }
    return reply(good);
  };
  await generate(row, [photo], true);
  assert.deepEqual(sent[0].thinkingConfig, { thinkingLevel: "minimal" });
  assert.equal(sent[1].thinkingConfig, undefined, "retry has no thinking setting");
  assert.ok(sent[1].responseSchema, "schema is kept on that retry");
  process.env.GEMINI_MODEL = "m1,m2";
});

test("a slow first model is raced by the second, the first good answer wins", async () => {
  resetAiSpeed();
  process.env.GEMINI_MODEL = "slow,fast";
  process.env.GEMINI_HEDGE_MS = "0";
  const seen = [];
  globalThis.fetch = async (u, init) => {
    seen.push(String(u).includes("slow") ? "slow" : "fast");
    if (String(u).includes("slow"))
      return new Promise((ok, no) => init.signal.addEventListener("abort", () => no(new Error("aborted"))));
    return reply(good);
  };
  const t = Date.now();
  const out = await generate(row, [photo], true);
  assert.equal(out.tags.split(", ").length, 13);
  assert.ok(Date.now() - t < 2000, "did not wait for the slow model");
  assert.deepEqual(seen.sort(), ["fast", "slow"]);
  delete process.env.GEMINI_HEDGE_MS;
  process.env.GEMINI_MODEL = "m1,m2";
});

test("before any timing, lite models are tried first", async () => {
  resetAiSpeed();
  process.env.GEMINI_MODEL = "gemini-3.8-flash,gemini-3.5-flash-lite,gemini-3.6-flash,gemini-3.1-flash-lite";
  process.env.GEMINI_HEDGE_MS = "60000";
  let first = "";
  globalThis.fetch = async (u) => {
    first ||= decodeURIComponent(String(u).split("/models/")[1].split(":")[0]);
    return reply(good);
  };
  await generate(row, [photo], true);
  assert.equal(first, "gemini-3.5-flash-lite");
  delete process.env.GEMINI_HEDGE_MS;
  process.env.GEMINI_MODEL = "m1,m2";
});

test("folder namer asks for kind, shape, style and a band only, and cleans the answer", async () => {
  resetAiSpeed();
  const bodies = [];
  globalThis.fetch = async (u, init) => {
    bodies.push(JSON.parse(init.body));
    return reply({ kind: "Ring", shape: "Oval!!", style: "Halo", band: "3-4g", metal: "gold" });
  };
  const out = await nameFolder([photo, photo, photo]);
  assert.deepEqual(out, { kind: "Ring", shape: "Oval", style: "Halo", band: "3-4g" });
  assert.equal(bodies[0].contents[0].parts.length, 3, "prompt and two photos only");
  assert.match(bodies[0].contents[0].parts[0].text, /Never name a metal, a gemstone/);
  globalThis.fetch = async () => new Response("no", { status: 429 });
  resetAiSpeed();
  await assert.rejects(nameFolder([photo]), (e) => e.expose === true && /busy|limit/.test(e.message));
});

test("3D guidance passes one photo and only returns bounded geometry data", async ()=>{
  const {spinGuide}=await import("../lib/services.js");
  const original=globalThis.fetch;
  const guide={category:"ring",tone:"white",depth:12,contours:[[100,100,900,100,900,900,100,900],[300,300,700,300,700,700,300,700]]};
  try{
    resetAiSpeed();
    let body;
    globalThis.fetch=async (_,options)=>{
      body=JSON.parse(options.body);
      return reply({...guide,depth:130,url:"ignore",code:"ignore"});
    };
    assert.deepEqual(await spinGuide(photo),{...guide,depth:35});
    assert.equal(body.contents[0].parts.length,2);
    assert.equal(body.contents[0].parts[1].inline_data.mime_type,"image/jpeg");
    assert.equal(body.generationConfig.responseMimeType,"application/json");
    for(const bad of [{category:"unclear"},{contours:[[0,0,1001,0,0,100]]},{contours:[[0,0,0,0,0,0]]},{depth:null}]){
      globalThis.fetch=async()=>reply({...guide,...bad});
      await assert.rejects(spinGuide(photo),/No reliable outline/);
    }
    await assert.rejects(spinGuide(Buffer.from("not an image")),/readable/);
  }finally{globalThis.fetch=original;}
});

test("3D reference helps estimate band and setting while invalid dimensions are discarded",async()=>{
  const {spinGuide}=await import("../lib/services.js");
  const original=globalThis.fetch;
  const guide={category:"ring",tone:"rose",depth:15,contours:[[100,450,900,450,900,550,100,550]]};
  let body;
  try{
    resetAiSpeed();
    const extra={settingBox:[350,250,650,750],bandPercent:7};
    globalThis.fetch=async (_,options)=>{
      body=JSON.parse(options.body);
      return reply({...guide,ringView:"face",...extra});
    };
    assert.deepEqual(await spinGuide(photo,photo),{...guide,...extra});
    assert.equal(body.contents[0].parts.length,3);
    globalThis.fetch=async()=>reply({...guide,ringView:"face",bandPercent:95,settingBox:[0,0,2000,50]});
    assert.deepEqual(await spinGuide(photo),guide);
  }finally{globalThis.fetch=original;}
});
