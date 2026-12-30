import test from "node:test";
import assert from "node:assert/strict";
import { readConsole, scrubLine } from "../lib/server-console.js";

const env = {
  SERVER_LOGS_ADMIN_ID: "admin", RENDER_SERVICE_ID: "srv-main",
  RENDER_WORKER_SERVICE_ID: "srv-worker", RENDER_WORKSPACE_ID: "tea-test",
  RENDER_LOGS_API_KEY: "private-value"
};
const params = { source: "worker", type: "app" };
process.env.APPLICATION_LOGS_ENABLED = "true";

test("only the configured admin can access a configured stream", async () => {
  let calls = 0;
  const probe = (owner, body = params, config = env) => readConsole(owner, body, config, () => calls++);
  assert.equal((await probe("seller")).status, 404);
  assert.equal((await probe("admin", params, {})).status, 404);
  assert.equal((await probe("admin", {source:"main",type:"request"})).status, 400);
  assert.equal((await probe("admin", {...params,source:"srv-other"})).status, 400);
  assert.equal((await probe("admin", params, {...env,RENDER_WORKER_SERVICE_ID:""})).status, 503);
  process.env.APPLICATION_LOGS_ENABLED = "false";
  try { assert.equal((await probe("admin")).status, 404); }
  finally { process.env.APPLICATION_LOGS_ENABLED = "true"; }
  assert.equal(calls, 0);
});

for (const [source,type] of [["worker","app"],["main","build"]]) {
  test(source + " " + type + " is scoped, sanitized and oldest first", async () => {
    const resource = "srv-" + source;
    const row = (second, service = resource, stream = type) => ({
      timestamp: "2026-01-01T01:00:0" + second + "Z",
      labels: [{name:"resource",value:service},{name:"type",value:stream},{name:"level",value:"warn"}],
      message: "event " + second + " private-value"
    });
    let url, options;
    const result = await readConsole("admin", {source,type,resource:"other"}, env, async (u,o) => {
      url = new URL(u);
      options = o;
      return Response.json({logs:[row(3),row(2,"other"),row(2,resource,"request"),row(1)]});
    });
    assert.equal(url.origin + url.pathname,"https://api.render.com/v1/logs");
    assert.deepEqual(Object.fromEntries(url.searchParams),{ownerId:"tea-test",resource,type,direction:"backward",limit:"100"});
    assert.equal(options.headers.Authorization,"Bearer private-value");
    assert.equal(options.cache,"no-store");
    assert.equal(options.redirect,"error");
    assert.deepEqual(result.rows.map(r => r.message),["event 1 [redacted]","event 3 [redacted]"]);
  });
}
test("mask credentials, email, database URLs, query strings and terminal escapes", () => {
  const line = scrubLine("\x1b[31mfailed\x1b[0m test@example.org mongodb+srv://secret@server /api/auth?code=abc Bearer token123\npassword=abc",env);
  assert.equal(line,"failed [email] [database] [url] [redacted]\n[redacted]");
});
test("never relay upstream errors or token", async () => {
  for (const status of [401,429,500]) {
    const result = await readConsole("admin",params,env,async () => new Response("private-value",{status}));
    assert.equal(result.status,status === 429 ? 429 : 502);
    assert.ok(!result.error.includes("private-value"));
  }
});
