// The rules code enforces, whatever the AI does. Run: node --test "tests/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork } from "../runtime/kernel.js";
import { runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { ScriptedModel } from "./scripted_model.mjs";
import { Case } from "../js/case.js";
import { Helpers } from "../js/helpers.js";
import { Words } from "../js/words.js";
import { App } from "../js/app.js";
import { registerActions } from "../site-actions.js";
import directory from "../data/helpers.js";
import schemas from "../data/schemas.js";

const LIMIT = { ok: true, verdict: "over", employerMustPay: true, limit: 35400, overBy: 44600, homeRule: { summary: "An agency may charge at most Rs 30,000 plus GST." } };
const OFFER = { verdict: "do_not_pay", reasons: [{ says: "They ask you to pay to get the job." }] };
const NO_SIGNS = { verdict: "no_signs_found", note: { hi: "ठगी के कोई निशान नहीं मिले।" } };
const contacted = [];

/** Stands in for the bridge: records each contact and gives a saved answer. */
class FakeClient {
  static replies = { calculate_limit: LIMIT, check_offer_text: OFFER, check_message: NO_SIGNS };
  static effect = "read";
  constructor(url) { this.url = url; }
  async connect() { contacted.push(this.url); }
  async request(op, p) { return op === "catalog" ? Object.keys(FakeClient.replies).map((name) => ({ name, effect: FakeClient.effect })) : (this.sent = p, FakeClient.sent = p.args, FakeClient.replies[p.name]); }
  dispose() {}
}
const fresh = () => { contacted.length = 0; return new Case(new Helpers(directory, schemas, FakeClient)); };
const v = (o) => Object.entries(o).map(([field, value]) => ({ field, value }));
const FEE = [{ helper: "fee_limit", values: v({ from: "IN", to: "AE", job: "general", asked: "80000" }) }];
const MESSAGE = [{ helper: "message_check", values: v({ text: "@message" }) }];
const HI = { summary_hi: "रकम हद से 44,600 रुपये ज़्यादा है।", summary_en: "Rs 44,600 over the limit." };
const point = (more) => ({ kind: "reason", result_id: "r1", quote: "An agency may charge at most Rs 30,000 plus GST.", hi: "एजेंट 30,000 रुपये और GST ले सकता है।", en: "At most Rs 30,000 plus GST.", ...more });
const asked = async (c, asks) => { c.approve(asks, asks.map((a) => a.helper)); return c.askHelpers(asks); };

test("private details are hidden, but an amount or a link stays", () => {
  const { text } = Words.mask("कॉल 98765 43210 या +91-9876543210, ram.k@okaxis, a@b.com, ABCDE1234F, 1234 5678 9012, ₹1,20,000 दो https://x.in/pay");
  for (const secret of ["43210", "okaxis", "a@b.com", "ABCDE1234F", "5678"]) assert.ok(!text.includes(secret), secret);
  assert.ok(text.includes("₹1,20,000") && text.includes("https://x.in/pay"));
  assert.ok(!Words.mask("९८७६५४३२१०").text.includes("9876"), "Hindi digits too");
  assert.ok(Words.mask("फ़ीस 1500000 रुपये, 25 दिसंबर 2026").text.includes("1500000"));
});

test("no site is contacted without permission, and permission is for one exact request", async () => {
  const c = fresh(); c.say("दुबई, 80,000 रुपये");
  assert.equal((await c.askHelpers(FEE)).ok, false);
  c.approve(FEE, ["fee_limit"]);
  const other = structuredClone(FEE); other[0].values[3].value = "90000";
  assert.equal((await c.askHelpers(other)).ok, false);
  assert.equal((await c.askHelpers(FEE)).ok, false, "a refused request uses the permission up");
  assert.equal(contacted.length, 0);
});

test("a site the person unticked is not contacted", async () => {
  const c = fresh(); c.say("दुबई, 80,000 रुपये");
  const asks = [...FEE, ...MESSAGE]; c.approve(asks, ["fee_limit"]);
  const r = await c.askHelpers(asks);
  assert.deepEqual(r.sites.map((s) => s.status), ["answered", "not_allowed"]);
  assert.equal(contacted.length, 1);
});

test("the guide gets a status, never a site's words, and wrong fields are refused", async () => {
  const c = fresh(); c.say("80,000 रुपये");
  const r = await asked(c, FEE);
  assert.deepEqual(r, { ok: true, sites: [{ helper: "fee_limit", status: "answered", result_id: "r1" }] });
  assert.ok(!JSON.stringify(c.getState()).includes("GST"));
  for (const bad of [{ to: "XX" }, { asked: "बहुत" }, { nope: "1" }]) assert.equal(c.plan([{ helper: "fee_limit", values: v({ from: "IN", to: "AE", job: "general", asked: "1", ...bad }) }]).ok, false);
  assert.match(c.plan([{ helper: "fee_limit", values: v({ from: "IN" }) }]).reason, /needs "to"/);
});

test("the card marks what the AI worked out, and an answer to a question is not sent as the message", () => {
  const c = fresh(); c.say("एजेंट 80,000 रुपये माँग रहा है"); c.showQuestion({ hi: "किस देश में?", en: "Where?" }); c.say("दुबई");
  const { plans } = c.plan([...FEE, ...MESSAGE]);
  const from = Object.fromEntries(plans[0].sending.map((s) => [s.field, s.from]));
  assert.equal(from.asked, "said"); assert.equal(from.to, "read");
  assert.equal(plans[1].args.text, "एजेंट 80,000 रुपये माँग रहा है");
});

test("invented numbers and quotes, and vouching, are refused", async () => {
  const c = fresh(); c.say("80,000 रुपये"); await asked(c, FEE);
  const show = (p, s = {}) => c.showAnswer({ ...HI, ...s, points: [point(p)] });
  assert.match(show({ hi: "एजेंट 50,000 रुपये ले सकता है।" }).reason, /50000/);
  assert.match(show({ hi: "एजेंट ५०,००० रुपये ले सकता है।" }).reason, /50000/);
  assert.match(show({ quote: "The agent is registered." }).reason, /quote/);
  assert.match(show({ result_id: "r9" }).reason, /r9/);
  assert.match(show({}, { summary_hi: "यह नौकरी असली है।" }).reason, /never say/);
  assert.match(show({}, { summary_en: "This offer looks genuine." }).reason, /never say/);
  assert.match(show({ hi: "At most 30,000" }).reason, /Hindi/);
  assert.equal(show({}).ok, true);
  assert.equal(c.answer.level, "stop");
});

test("one site's 'no signs' never cancels another's warning, and alone is 'not proven'", async () => {
  const c = fresh(); c.say("80,000 रुपये भेजो"); await asked(c, MESSAGE);
  assert.equal(c.verdict().level, "unproven");
  await asked(c, FEE);
  assert.equal(c.verdict().level, "stop");
  assert.equal(c.fallback(), true, "without the AI, the page still gives the warning");
  assert.match(c.answer.headline.hi, /रुकिए/);
});

test("a site function that changes something is never run", async () => {
  const c = fresh(); c.say("80,000 रुपये"); FakeClient.effect = "write"; FakeClient.sent = null;
  assert.equal((await asked(c, FEE)).sites[0].status, "no_answer");
  assert.equal(FakeClient.sent, null);
  FakeClient.effect = "read";
});

test("both agents work through the real runtime, and the reader cannot contact a site", async () => {
  const config = JSON.parse(await readFile(new URL("../my_way_in.network.json", import.meta.url)));
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url)));
  const network = new AgentNetwork(config, "my_way_in");
  App.case.helpers.Client = FakeClient;
  App.case.reset(); App.case.say("दुबई की नौकरी, 80,000 रुपये माँगे");
  const registry = new ActionRegistry();
  const scope = { base: "http://localhost:8080", network: "my_way_in" };
  await registerActions({ register: registry.register.bind(registry, scope) });
  const model = new ScriptedModel([
    { tool: "website_get_case" }, { tool: "website_find_helpers", arguments: { topic: "job_abroad" } },
    { tool: "website_ask_helpers", arguments: { asks: FEE } }, { tool: "reader", arguments: { request: "Is the fee allowed?" } },
    { tool: "website_read_results" }, { tool: "website_show_answer", arguments: { ...HI, points: [point({})] } },
    { text: "shown" }, { text: "जवाब स्क्रीन पर है।" },
  ]);
  const cards = [];
  await runAgent({
    network, manifest, actions: registry, baseOrigin: scope.base, displayOrigin: "localhost:8080", trace: new TraceBus(), isTop: true,
    frontMan: network.findFrontMan(), history: [], llm: model,
    confirmWebsiteActions: async (items) => { cards.push(items[0].action); App.case.approve(items[0].arguments.asks, ["fee_limit"]); return true; },
  }, "guide", { request: "दुबई की नौकरी, 80,000 रुपये माँगे" });
  assert.deepEqual(cards, ["ask_helpers"]);
  assert.equal(App.case.answer?.level, "stop");
  assert.deepEqual(model.toolNames(4).sort(), ["website_read_results", "website_show_answer"]);
  assert.ok(!model.toolNames(0).includes("website_read_results"));
  assert.ok(!JSON.stringify(model.toolResults(7)).includes("An agency may charge"), "the guide never sees a site's words");
  let size = 0; for (const call of model.calls) size = Math.max(size, JSON.stringify(call).length);
  console.log("largest model call, characters:", size);
});
