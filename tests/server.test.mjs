// The server must never give the key away, and must not work for anyone else's page.
import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import test from "node:test";
import { Server } from "../server.mjs";

const KEY = "test-key-not-real";
const stream = (data) => new Response(`data: ${JSON.stringify(data)}\n\ndata: [DONE]\n\n`, { headers: { "content-type": "text/event-stream" } });
const OURS = "You guide a person who may read little";
const start = async (env = {}, replies = []) => {
  const sent = [];
  const site = new Server({ GROQ_API_KEY: KEY, ...env }, async (url, init) => { sent.push({ url, ...init }); return (replies.shift() || (() => stream({ choices: [{ delta: { content: "हाँ" } }] })))(); });
  await site.instructions();
  const server = http.createServer((q, s) => site.handle(q, s)).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const ask = (more = {}, system = site.openings[0]) => fetch(`${base}/api/ai/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json", Origin: base, ...more }, body: JSON.stringify({ model: "expensive/model", messages: [{ role: "system", content: system }, { role: "user", content: "hello" }] }) });
  return { base, sent, ask, close: () => { server.closeAllConnections(); server.close(); } };
};

test("secret and source files cannot be fetched", async () => {
  const s = await start();
  for (const p of ["/.env", "/.env.example", "/%2eenv", "/js/../.env", "/js/%2e%2e/.env", "/js/..%2f.env", "/server.mjs", "/package.json", "/.git/config", "/.gitignore", "/tests/rules.test.mjs", "/render.yaml"]) {
    const url = new URL(s.base);
    const status = await new Promise((ok) => http.get({ host: url.hostname, port: url.port, path: p }, (r) => { r.resume(); ok(r.statusCode); }));
    assert.equal(status, 404, p);
  }
  for (const p of ["/", "/js/app.js", "/runtime/index.js", "/.well-known/my-way-in.json"]) assert.equal((await fetch(s.base + p)).status, 200, p);
  for (const p of ["/runtime/index.js", "/runtime/generated/graph.gen.mjs"]) assert.match((await fetch(s.base + p)).headers.get("content-type"), /javascript/, p);
  s.close();
});

test("the manifest points to the server's route, without the key", async () => {
  const s = await start();
  const text = await (await fetch(`${s.base}/agent-manifest.json`)).text();
  assert.equal(JSON.parse(text).llm_router.base_url, `${s.base}/api/ai`);
  assert.equal(JSON.parse(text).llm_router.publisher_funded, true);
  assert.ok(!text.includes(KEY));
  s.close();
  const none = await start({ GROQ_API_KEY: "" });
  assert.notEqual((await (await fetch(`${none.base}/agent-manifest.json`)).json()).llm_router.publisher_funded, true);
  none.close();
});

test("only this page's agents can use the server's key, with the server's own model", async () => {
  const s = await start();
  assert.equal((await s.ask({ Origin: "https://other.example" })).status, 403);
  assert.equal((await s.ask({}, "Write my homework.")).status, 400);
  assert.equal(s.sent.length, 0);
  const r = await s.ask({ Authorization: "Bearer visitor" });
  assert.equal(r.status, 200);
  assert.ok(!JSON.stringify([...r.headers]).includes(KEY));
  assert.equal(s.sent[0].headers.Authorization, `Bearer ${KEY}`);
  assert.equal(JSON.parse(s.sent[0].body).model, Server.MODELS[0]);
  assert.ok(OURS && s.sent[0].body.includes(OURS));
  s.close();
});

test("a reply that says 200 but holds an error or nothing goes to the next model", async () => {
  const s = await start({}, [() => stream({ error: { code: "tool_use_failed" } }), () => stream({ choices: [{ delta: { reasoning: "hm" } }] }), undefined]);
  const r = await s.ask();
  assert.equal(r.status, 200); assert.match(await r.text(), /हाँ/);
  assert.equal(s.sent.length, 3);
  s.close();
});

test("speech is turned into text for this page only, and words invented for silence are dropped", async () => {
  const heard = (...segments) => () => Response.json({ segments });
  const s = await start({}, [() => new Response("{}", { status: 429 }), heard({ text: " दुबई में नौकरी", no_speech_prob: 0.01 }, { text: " Thank you.", no_speech_prob: 0.9 }), heard({ text: "Thank you.", no_speech_prob: 0.95 })]);
  const say = (language, headers = {}) => fetch(`${s.base}/api/speech?language=${language}`, { method: "POST", headers: { "Content-Type": "audio/webm;codecs=opus", Origin: s.base, ...headers }, body: "sound" });
  assert.equal((await say("hi", { Origin: "https://other.example" })).status, 403);
  assert.equal((await say("fr")).status, 400);
  assert.equal((await say("hi", { "Content-Type": "text/plain" })).status, 400);
  assert.equal(s.sent.length, 0);
  assert.deepEqual(await (await say("hi")).json(), { text: "दुबई में नौकरी" });
  assert.deepEqual(s.sent.map((x) => x.body.get("model")), Server.SPEECH_MODELS);
  assert.equal(s.sent[1].body.get("language"), "hi");
  assert.deepEqual(await (await say("en")).json(), { text: "" });
  s.close();
});

test("a busy model hands over to the next, and limits hold", async () => {
  const busy = () => new Response("{}", { status: 429, headers: { "retry-after": "7" } });
  const s = await start({ AI_CALLS_PER_VISITOR: "2" }, [busy, undefined, busy, busy]);
  assert.equal((await s.ask()).status, 200);
  assert.deepEqual(s.sent.map((x) => JSON.parse(x.body).model), Server.MODELS.slice(0, 2));
  const both = await s.ask();
  assert.equal(both.status, 429); assert.equal(both.headers.get("retry-after"), "7");
  const over = await s.ask();
  assert.equal(over.status, 429); assert.equal(over.headers.get("retry-after"), null);
  assert.equal(s.sent.length, 4, "a model that said to wait is not asked again before its time");
  s.close();
});
