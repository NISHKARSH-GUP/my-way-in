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
import { FewerCalls } from "../js/fewer-calls.js";
import { Amounts } from "../js/amounts.js";
import { registerActions as shareWithSites } from "../bridge/bridge-actions.js";
import { SettingsWords } from "../js/settings-words.js";
import { Patience } from "../js/patience.js";
import { registerActions } from "../site-actions.js";
import { OwnAdvice } from "../js/own-advice.js";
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
  for (const bad of [{ to: "XX" }, { asked: "बहुत" }, { nope: "1" }]) assert.equal(c.plan([{ helper: "fee_limit", values: v({ from: "IN", to: "AE", job: "general", asked: "1", ...bad }) }]).ok, false);
  assert.match(c.plan([{ helper: "fee_limit", values: v({ from: "IN" }) }]).reason, /needs "to"/);
});

test("the card marks what the AI worked out, and an answer to a question is not sent as the message", () => {
  const c = fresh(); c.say("एजेंट 80,000 रुपये माँग रहा है"); c.showQuestion({ helper: "fee_limit", field: "to", hi: "किस देश में?", en: "Where?" }); c.say("दुबई");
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
  assert.match(show({ hi: "यह illegal है।" }).reason, /illegal/);
  assert.deepEqual(Words.englishIn("eMigrate या cybercrime.gov.in पर GST, OTP और WhatsApp देखिए"), []);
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

test("private numbers are hidden, but amounts and dates stay", () => {
  for (const t of ["022-2345 6789", "987.654.3210", "(98765) 43210", "wa.me/919876543210", "OTP 482913", "मेरा ओटीपी है 482913", "PIN: 4321", "खाता 123456789012", "९८७६५ ४३२१०", "௯௮௭௬௫௪௩௨௧௦", "９８７６５４３２１０"]) assert.match(Words.mask(t).text, /hidden/, t);
  for (const t of ["80000-90000 रुपये", "50000 60000", "₹1,50,00,000", "25-12-2026 10:30", "2026 में 80000", "1 लाख 20 हज़ार"]) assert.doesNotMatch(Words.mask(t).text, /hidden/, t);
  for (const t of ["कंपनी genuine है", "It is 100% real", "नौकरी असली है"]) assert.ok(Words.vouches(t), t);
  for (const t of ["यह सुरक्षित नहीं है", "It is not safe"]) assert.ok(!Words.vouches(t), t);
});

test("obvious facts are filled in, not asked, and Hindi never goes to an English-only site", () => {
  const c = fresh(); c.say("क़तर में नौकरी, 60000 माँगे");
  const p = c.plan([{ helper: "fee_limit", values: v({ to: "QA", asked: "60000" }) }]);
  assert.equal(p.plans[0].args.job, "general"); assert.equal(p.plans[0].args.from, "IN");
  for (const q of [{ helper: "fee_limit", field: "job" }, { helper: "offer_check", field: "text" }]) assert.equal(c.showQuestion({ ...q, hi: "क्या?", en: "What?" }).ok, false);
  for (const text of ["@message", "क़तर job"]) assert.match(c.plan([{ helper: "offer_check", values: v({ text }) }]).reason, /cannot read Hindi/);
  assert.equal(c.needless, true);
  assert.match(c.helpers.list("job_abroad").find((h) => h.helper === "offer_check").inputs.join(), /never ask for it/);
  assert.match(c.plan([{ helper: "offer_check", values: v({ language: "en" }) }]).reason, /needs "text"/);
  assert.ok(c.plan([{ helper: "offer_check", values: v({ text: "A job in Qatar for 60000 rupees" }) }]).ok);
});

test("the formal word for employer is shown as the everyday one", async () => {
  const c = fresh(); c.say("80,000 रुपये"); await asked(c, FEE);
  const quote = Words.flatten(c.results[0].result).find((x) => /[a-z]{4}/i.test(x) && x.length > 12);
  const r = c.showAnswer({ summary_hi: "ख़र्च नियोक्ता देता है।", summary_en: "The employer pays.", points: [{ kind: "reason", result_id: "r1", quote, hi: "नियोक्ता से बात कीजिए।", en: "Talk to the employer." }] });
  assert.equal(r.ok, true, r.reason);
  assert.ok(!JSON.stringify([c.answer.summary, c.answer.points[0].hi]).includes("नियोक्ता"));
});

test("the answer says taking a fee is illegal, never giving one", () => {
  assert.equal(Words.corrected("UAE में भर्ती फ़ीस देना गैरक़ानूनी है।"), "UAE में भर्ती फ़ीस लेना गैरक़ानूनी है।");
  assert.equal(Words.corrected("भर्ती शुल्क देना ग़ैरक़ानूनी है।"), "भर्ती शुल्क लेना ग़ैरक़ानूनी है।");
  assert.equal(Words.corrected("फ़ीस देना ज़रूरी नहीं है।"), "फ़ीस देना ज़रूरी नहीं है।");
});

test("only a missing required fact is asked, and only once", () => {
  const c = fresh(); c.say("एजेंट 80,000 माँग रहा है");
  const q = { helper: "fee_limit", hi: "किस देश में?", en: "Where?" };
  assert.equal(c.showQuestion({ ...q, field: "monthlyPay" }).ok, false);
  assert.equal(c.showQuestion({ ...q, field: "to" }).ok, true);
  assert.ok(c.question.choices.some((x) => x.hi.includes("कुवैत")));
  c.say("कुवैत");
  assert.equal(c.showQuestion({ ...q, field: "to" }).ok, false);
});

test("steps with nothing to decide use no AI call", async () => {
  const c = fresh(); c.say("80,000 रुपये");
  const tools = (...n) => n.map((name) => ({ function: { name } }));
  const guide = tools("website_find_helpers", "website_ask_helpers", "reader"), reader = tools("website_read_results", "website_show_answer");
  const user = { role: "user", content: "x" }; const did = (name, ok) => ({ role: "tool", name, content: JSON.stringify({ result: { ok } }) });
  assert.equal(FewerCalls.next({ messages: [user], tools: guide }, c), null, "the AI chooses the topic");
  assert.equal(FewerCalls.next({ messages: [user, did("website_ask_helpers", true)], tools: guide }, c), null, "no site answered");
  await asked(c, FEE);
  assert.equal(FewerCalls.next({ messages: [user, did("website_ask_helpers", true)], tools: guide }, c).tool, "reader");
  assert.equal(FewerCalls.next({ messages: [user], tools: reader }, c).tool, "website_read_results");
  assert.equal(FewerCalls.next({ messages: [user, did("website_show_answer", false)], tools: reader }, c), null, "a refused answer goes back to the AI");
  assert.equal(FewerCalls.next({ messages: [user, did("website_show_answer", true)], tools: reader }, c).text, "shown");
});

test("the settings panel changes to Hindi, and wrong lines are corrected in both languages", () => {
  assert.equal(SettingsWords.say(" Save and start\n", true), " सहेजकर शुरू कीजिए\n");
  assert.equal(SettingsWords.say("Save and start", false), "Save and start");
  assert.match(SettingsWords.say("Groq key detected. Recommended settings are ready.", true), /^यह Groq की key/);
  for (const hindi of [true, false]) {
    assert.match(SettingsWords.say("In use: alibaba/qwen3.8-flash (this site's model) · paid for by this site, no key needed", hindi), /Groq/);
    assert.doesNotMatch(SettingsWords.say("Saved setups are kept in this browser for this site.", hindi), /Saved setups/);
  }
  assert.equal(SettingsWords.say("Something new", true), "Something new");
});

test("an answer cannot claim that the agent is unregistered, because no site looks that up", () => {
  for (const t of ["दुबई में भी ग़ैरक़ानूनी है; एजेंट पंजीकृत नहीं है, इसलिए भुगतान न करें", "एजेंट के पास लाइसेंस नहीं है।", "और पंजीकरण नहीं दिखा रहा", "The agent is not verified, so do not pay.", "The agent is unregistered.", "The agent has no licence.", "The agent lacks registration."]) assert.ok(Words.claimsRegistration(t), t);
  for (const t of ["एजेंट पंजीकृत है या नहीं देखें।", "देखें कि एजेंट पंजीकृत है या नहीं।", "लाइसेंस नंबर जाँचिए।", "Check whether the agent is not registered.", "Check the agent on the eMigrate list of registered recruiters.", "The agent gave no company name.", "अगर एजेंट के पास लाइसेंस नहीं है, तो पैसे मत दीजिए।"]) assert.ok(!Words.claimsRegistration(t), t);
});

test("an answer cannot say that GST is included in the Rs 30,000 limit", () => {
  for (const t of ["कोई भर्ती एजेंट 30,000 रुपये (GST सहित) से ज़्यादा चार्ज नहीं कर सकता।", "GST सहित 30,000 रुपये", "Rs 30,000 including GST"]) assert.ok(Words.includesGst(t), t);
  for (const t of ["30,000 रुपये + GST", "सीमा GST सहित 35,400 रुपये है।", "Rs 30,000 plus GST, so Rs 35,400", "30,000 रुपये और GST, यानी GST सहित 35,400 रुपये"]) assert.ok(!Words.includesGst(t), t);
});

test("the page never tells the person to send money", async () => {
  for (const t of ["पैसा आज ही भेजें", "Send the money today", "आज ही पैसे भेज दीजिए।", "एजेंट को रोकिए, फ़ीस तुरंत दें।", "भुगतान करें।", "You should pay now.", "Check the licence, then pay the agent."]) assert.ok(Words.tellsToPay(t), t);
  for (const t of ["पैसे मत भेजिए।", "भुगतान न करें और 1930 पर कॉल करें।", "फ़ीस न दें।", "एजेंट आज ही पैसे भेजने को कह रहा है।", "The agent wants you to send the money today.", "Do not send money.", "Do not send the money by UPI now.", "Before you pay, check the licence.", "If you have already paid, call 1930.", "In the UAE, the employer must pay recruitment costs.", "Stop, pay nothing.", "पैसे माँगने वाले की शिकायत करें।", "पैसे देने से पहले लाइसेंस जाँचें।"]) assert.ok(!Words.tellsToPay(t), t);
  const c = fresh(); c.say("80,000 रुपये"); await asked(c, FEE);
  const quote = Words.flatten(c.results[0].result).find((x) => /[a-z]{4}/i.test(x) && x.length > 12);
  const points = [{ kind: "step", result_id: "r1", quote, hi: "रुक जाइए।", en: "Stop and check the agent." }];
  assert.equal(c.showAnswer({ summary_hi: "पैसा आज ही भेजें", summary_en: "Send the money today", points }).ok, false);
});

test("below a stop warning no line says how to pay, and the English summary is a real sentence", async () => {
  for (const t of ["Pay only by digital payment or bank draft.", "Ask for a receipt before paying.", "Verify the licence on eMigrate, demand a receipt, and if you have paid, contact the helpline 1930 immediately.", "लाइसेंस eMigrate पर देखें, रसीद माँगें, और अगर पैसा भेज दिया है तो तुरंत 1930 पर कॉल करें।", "Ask the agent for a receipt with their name, date and full amount, and verify their licence number on eMigrate before any payment.", "एजेंट से उनका नाम, तारीख और पूरी राशि वाला रसीद माँगें, और भुगतान से पहले eMigrate पर उनका लाइसेंस नंबर जाँचें।", "पैसे सिर्फ़ बैंक ड्राफ़्ट से दीजिए।"]) assert.ok(Words.howToPay(t), t);
  for (const t of ["Do not pay by UPI.", "Check the licence before you pay.", "पैसे मत दीजिए।", "पैसे देने से पहले लाइसेंस जाँचिए।", "Call 1930 if you paid.", "If you have already paid, ask for a receipt.", "अगर आपने पैसे दे दिए हैं, तो रसीद माँगिए।"]) assert.ok(!Words.howToPay(t), t);
  const c = fresh(); c.say("80,000 रुपये"); await asked(c, FEE);
  assert.equal(c.verdict().level, "stop");
  const quote = Words.flatten(c.results[0].result).find((x) => /[a-z]{4}/i.test(x) && x.length > 12);
  const point = { kind: "step", result_id: "r1", quote, hi: "रुक जाइए।", en: "Stop and check the agent." };
  const pay = { ...point, hi: "पैसे सिर्फ़ बैंक से दीजिए।", en: "Pay only by bank draft." };
  const answer = { summary_hi: "अभी रुक जाइए।", summary_en: "Stop for now and check the agent.", points: [pay, point] };
  assert.equal(c.showAnswer({ ...answer, summary_en: "Before You Pay" }).ok, false);
  assert.equal(c.showAnswer({ ...answer, points: [pay] }).ok, false);
  const r = c.showAnswer(answer);
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(c.answer.points.map((p) => p.en), [point.en]);
});

test("amounts in Hindi words are read by code, even misspelled, and the AI is checked against them", () => {
  for (const [text, want] of [["एजिन्ट असी हजार रूपे माग रहा है", [80000]], ["अस्सी हज़ार", [80000]], ["डेढ़ लाख", [150000]], ["ढाई लाख", [250000]], ["देड़ लाख रुपय", [150000]], ["देर लाख रुपये", [150000]], ["देर हो गई, 80,000 दिए", []], ["पैंतालीस, हजार, रुपये", [45000]], ["साड़े तीन लाख", [350000]], ["साढ़े तीन लाख", [350000]], ["सवा लाख", [125000]], ["पौने दो लाख", [175000]], ["1 लाख 20 हज़ार", [120000]], ["एक लाख बीस हजार पाँच सौ", [120500]], ["पैंतालीस हज़ार और महीने के बीस हज़ार", [45000, 20000]], ["45k mang raha hai", [45000]], ["२५ हज़ार", [25000]], ["नब्बे हजार", [90000]], ["पचपन हज़ार", [55000]], ["दो लोग नौकरी के लिए गए", []], ["80,000 रुपये", []]]) assert.deepEqual(Amounts.find(text), want, text);
  assert.equal(new Set(Amounts.units.values()).size, 100);
  const c = fresh();
  assert.match(c.say("दुबई में नौकरी, असी हजार माँगे"), /80000/);
  const ask = (asked) => c.plan([{ helper: "fee_limit", values: v({ to: "AE", asked }) }]);
  assert.match(ask("10000").reason, /80000/);
  assert.equal(ask("80000").ok, true);
  assert.equal(ask("80000").plans[0].sending.find((s) => s.field === "asked").from, "said");
  assert.equal(ask("10000").ok, false, "the AI cannot insist");
  assert.match(c.question.hi, /कितने रुपये/, "the page asks the person instead");
  assert.deepEqual(c.question.choices.map((x) => x.hi), ["80,000 रुपये"]);
  assert.equal(ask("80000").ok, false, "nothing is asked while a question is open");
  c.say("80,000 रुपये");
  assert.equal(ask("10000").plans[0].args.asked, 80000, "the person's figure is used, whatever the AI sends");
});

test("other sites get two reads, and the masking one keeps what a scam check needs", () => {
  const shared = new Map(); shareWithSites({ register: (a) => shared.set(a.name, a) });
  assert.deepEqual([...shared.keys()], ["find_helpers", "hide_private_details"]);
  for (const a of shared.values()) { assert.equal(a.effect, "read"); assert.deepEqual(a.callerOrigins, ["*"]); }
  const r = shared.get("hide_private_details").execute({ text: "9876543210 पर 80,000 भेजो, UPI ram@ybl, OTP 482913, https://x.in/a" });
  assert.equal(r.hidden_count, 3);
  assert.ok(r.text.includes("80,000") && r.text.includes("https://x.in/a"));
  assert.doesNotMatch(r.text, /9876543210|ram@ybl|482913/);
  const started = Date.now();
  for (const c of ["a", "1", "1 ", "a.", "९", "OTP ", "account number ", "account no 1", "482913 is "]) shared.get("hide_private_details").execute({ text: c.repeat(8000).slice(0, 8000) });
  assert.ok(Date.now() - started < 2000, "a long message must not freeze the caller's page");
});

test("a refused model call waits as long as the provider asks, then goes through", async () => {
  let calls = 0; const waits = [];
  const busy = (text) => new Response(text, { status: 429 });
  const go = Patience.wrap((s) => waits.push(s), async () => ((calls += 1) === 1 ? busy("Please try again in 50ms.") : new Response("ok")));
  assert.equal((await go("https://x.example/v1/chat/completions", { method: "POST" })).status, 200);
  assert.deepEqual([calls, waits], [2, [0.05, 0]]);
  const long = Patience.wrap(() => {}, async () => busy("Please try again in 12m30s."));
  assert.equal((await long("https://x.example/v1/chat/completions", { method: "POST" })).status, 429, "a long wait is not worth it");
  calls = 0; await go("https://x.example/data.json"); assert.equal(calls, 1, "other requests are left alone");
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
    { tool: "website_find_helpers", arguments: { topic: "job_abroad" } },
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
  assert.deepEqual(model.toolNames(3).sort(), ["website_read_results", "website_show_answer"]);
  assert.ok(!model.toolNames(0).includes("website_read_results"));
  assert.ok(!JSON.stringify(model.toolResults(6)).includes("An agency may charge"), "the guide never sees a site's words");
  let size = 0; for (const call of model.calls) size = Math.max(size, JSON.stringify(call).length);
  console.log("largest model call, characters:", size);
});

test("the fee must be one the person said, or a sum of what they said", () => {
  const plan = (words, asked) => { const c = fresh(); c.say(words); return [c.plan([{ helper: "fee_limit", values: v({ to: "AE", asked }) }]).ok, c]; };
  assert.equal(plan("दुबई, 50,000 अभी और 30,000 बाद में", "80000")[0], true);
  assert.equal(plan("दुबई, 500 रुपये माँगे", "500")[0], true);
  const [ok, c] = plan("दुबई की नौकरी, एजेंट पैसे माँग रहा है", "50000");
  assert.equal(ok, false); assert.match(c.question.hi, /कितने रुपये/, "an invented fee is never sent");
  c.say("पता नहीं");
  assert.match(c.plan([{ helper: "fee_limit", values: v({ to: "AE", asked: "50000" }) }]).reason, /Leave fee_limit out/);
});

const POLICE = [
  "मेरे आधार का ग़लत इस्तेमाल हुआ है, पुलिस आ रही है, वीडियो कॉल मत काटना, पैसे भेजो",
  "मुझे फ़ोन आया कि मेरा आधार ग़लत काम में इस्तेमाल हुआ है और पुलिस आएगी।",
  "My Aadhaar was misused, police are coming, do not cut the video call, send money.",
  "mera aadhaar galat kaam me use hua hai, police aa rahi hai, paise bhejo",
  "CBI अफ़सर बोल रहा है कि मेरे नाम पर केस है",
  "This is Mumbai Police. Your parcel has drugs. Transfer Rs 50,000 or you will be arrested.",
  "कस्टम से फ़ोन आया, पार्सल में ड्रग्स मिले हैं", "मुझे डिजिटल अरेस्ट किया है",
  "आपका बेटा गिरफ़्तार हो गया है, छुड़ाना है तो पैसे भेजिए",
];

test("a fake police call never stops at 'no sign found'", async () => {
  for (const t of POLICE) assert.ok(OwnAdvice.fakePolice(t), t);
  for (const t of ["मेरा आधार खो गया, क्या पुलिस में शिकायत करूँ?", "दुबई की नौकरी के लिए पुलिस वेरिफिकेशन चाहिए, 500 रुपये दिए", "Police clearance certificate is needed for the job, fee Rs 500", "I lost my SIM. Should I go to the police?", "मेरे खाते से ग़लत आदमी को पैसे भेज दिए", "दुबई में गोदाम की नौकरी है, एजेंट 80,000 रुपये माँग रहा है।", "Interview on video call, then send money for the visa", "आधार कार्ड में पता ग़लत है"]) assert.ok(!OwnAdvice.fakePolice(t), t);
  const c = fresh(); c.say(POLICE[0]); await asked(c, MESSAGE);
  assert.equal(c.readResults().verdict_shown_by_page, "stop");
  const r = c.showAnswer({ summary_hi: "ठगी का निशान नहीं मिला।", summary_en: "No sign of fraud was found.", points: [{ kind: "reason", result_id: "r1", quote: "ठगी के कोई निशान नहीं मिले।", hi: "ठगी के निशान नहीं मिले।", en: "No signs of fraud were found." }] });
  assert.equal(r.ok, true, r.reason);
  const shown = JSON.stringify(c.answer);
  assert.equal(c.answer.level, "stop");
  assert.match(shown, /1930/); assert.match(shown, /फ़ोन काट/); assert.match(shown, /पैसे मत दीजिए/);
  assert.doesNotMatch(shown, /निशान नहीं मिल/);
  assert.match(c.answer.note.en, /this page's own/);
  const d = fresh(); d.say(POLICE[0]); await asked(d, MESSAGE);
  const done = [{ role: "user", content: "x" }, { role: "tool", name: "website_ask_helpers", content: '{"ok":true}' }];
  assert.ok(FewerCalls.next({ messages: done, tools: [{ function: { name: "website_ask_helpers" } }] }, d).text, "the page's words need no AI");
  assert.equal(d.answer.level, "stop");
});

test("reading a long message for the page's own warnings does not freeze the page", () => {
  const started = Date.now();
  for (const t of ["पुलिस ", "police is ", "आधार ", "call ", "send ", "कनाडा ", "1 लाख "]) { OwnAdvice.find(t.repeat(8000).slice(0, 8000), "unproven"); Words.claimsRegistration(t.repeat(300)); }
  assert.ok(Date.now() - started < 2000);
});

test("the police warning is shown even when no site answered or the AI failed", () => {
  const c = fresh(); c.say(POLICE[1]);
  assert.equal(c.fallback(), true);
  assert.equal(c.answer.level, "stop"); assert.equal(c.answer.plain, false);
  const other = fresh(); other.say("नमस्ते"); assert.equal(other.fallback(), false);
});

test("a message that asks for money is never only 'not proven'", async () => {
  const c = fresh(); c.say("भैया, नया नंबर है, अस्पताल में हूँ, 5,000 रुपये भेज दो"); await asked(c, MESSAGE); c.fallback();
  assert.equal(c.answer.level, "careful"); assert.match(JSON.stringify(c.answer.points), /1930/);
  const plain = fresh(); plain.say("आपका पार्सल कल पहुँचेगा"); await asked(plain, MESSAGE); plain.fallback();
  assert.equal(plain.answer.level, "unproven");
});

test("a job in a country the fee check does not cover still gets India's limit", async () => {
  const c = fresh(); c.say("कनाडा में नौकरी है, एजेंट ढाई लाख रुपये माँग रहा है");
  assert.match(c.plan([{ helper: "fee_limit", values: v({ to: "GB", asked: "250000" }) }]).reason, /does not cover/);
  assert.equal(c.showQuestion({ helper: "fee_limit", field: "to", hi: "किस देश में?", en: "Where?" }).ok, false);
  c.fallback();
  assert.match(c.answer.note.hi, /कनाडा/); assert.deepEqual(c.answer.fee, { limit: 35400, asked: 250000 });
  assert.equal(c.answer.level, "stop"); assert.match(c.answer.points[0].hi, /35,400/);
  assert.equal(OwnAdvice.feeAsked("Canada job, salary 2 lakh, agent wants a fee"), null, "a wage is not taken for a fee");
  for (const t of ["दुबई में नौकरी", "I am in Canada, job in Dubai", "कनाडा घूमने जाना है", "चीनी का काम"]) assert.equal(OwnAdvice.uncovered(t), null, t);
  const tap = fresh(); tap.say("एजेंट 80,000 माँग रहा है"); tap.showQuestion({ helper: "fee_limit", field: "to", hi: "किस देश में?", en: "Where?" });
  tap.say(tap.question.choices.at(-1).hi); assert.ok(OwnAdvice.uncovered(tap.words()));
});

test("a site that cannot be reached is tried once more, and a missing fee check is said at the top", async () => {
  let tries = 0; let failures = 1; const connect = FakeClient.prototype.connect;
  FakeClient.prototype.connect = async () => { tries += 1; if (tries <= failures) throw new Error("offline"); };
  try {
    const c = fresh(); c.say("दुबई में नौकरी, एजेंट 80,000 रुपये माँग रहा है");
    assert.equal((await asked(c, FEE)).sites[0].status, "answered"); assert.equal(tries, 2);
    tries = 0; failures = 9;
    const d = fresh(); d.say("दुबई में नौकरी, एजेंट 80,000 रुपये माँग रहा है");
    assert.equal((await asked(d, FEE)).sites[0].status, "no_answer"); assert.equal(tries, 2);
    d.fallback(); assert.match(d.answer.note.en, /did not answer/); assert.equal(d.answer.fee.limit, 35400);
    tries = 0; failures = 0; FakeClient.replies.calculate_limit = { ok: false, reason: "no" };
    const e = fresh(); e.say("दुबई, 80,000 रुपये"); await asked(e, FEE); assert.equal(tries, 1, "a refusal is not tried again");
  } finally { FakeClient.prototype.connect = connect; FakeClient.replies.calculate_limit = LIMIT; }
});

test("every form of 'not registered' is refused, and advice to check it is not", () => {
  for (const t of ["The agent does not appear registered.", "The agent doesn't seem to be licensed.", "The agent appears unregistered.", "He is not on the eMigrate list.", "The agent could not be found on the list.", "The agent isn't licensed.", "The agent is registered.", "एजेंट पंजीकृत नहीं दिखता।", "एजेंट पंजीकृत नहीं लगता", "एजेंट का नाम सूची में नहीं है", "एजेंट ग़ैर-पंजीकृत है", "एजेंट पंजीकृत है।", "एजेंट पंजीकृत नहीं दिखता, देखें कि लाइसेंस है या नहीं।"]) assert.ok(Words.claimsRegistration(t), t);
  for (const t of ["Check whether the agent is registered or not.", "Look for the agent on the eMigrate list.", "Only registered agents may charge a fee.", "Ask for the licence number.", "जाँचिए कि एजेंट पंजीकृत है या नहीं।", "एजेंट का लाइसेंस नंबर eMigrate पर देखिए।", "The agent must be registered."]) assert.ok(!Words.claimsRegistration(t), t);
});

test("private numbers in other common forms are hidden, and amounts are not", () => {
  for (const t of ["482913 is your OTP", "Use 482913 as your verification code", "482913 आपका ओटीपी है", "account number 12345678", "A/c no. 123456", "खाता नंबर 12345678", "मेरा पैन abcde1234f", "passport k1234567"]) assert.match(Words.mask(t).text, /hidden/, t);
  for (const t of ["80000 रुपये, OTP मत बताना", "₹5000 is your fee, no OTP", "खाते में 150000 भेजो", "account number दो और 150000 भेजो", "Rs 50000 OTP", "https://x.in/k1234567", "account number 12345678 में 80,000 डालो"]) { const m = Words.mask(t).text; for (const n of t.match(/80,?000|150000|5000\b|50000|k1234567/g) || []) assert.ok(m.includes(n), `${t} -> ${m}`); }
});

test("an answer never permits paying, even beside a quote that forbids it", async () => {
  for (const t of ["You can pay the agent.", "You could safely send the fee.", "It is fine to pay.", "Paying the agent is okay.", "आप एजेंट को पैसे दे सकते हैं।", "फ़ीस देना ठीक है।", "भुगतान करने में कोई दिक्कत नहीं"]) assert.ok(Words.tellsToPay(t), t);
  for (const t of ["You cannot pay your way out.", "It is not safe to pay.", "एजेंट 30,000 रुपये ले सकता है।", "पैसे नहीं दे सकते, तो मना कर दीजिए।", "फ़ीस देना ठीक नहीं है।", "आप 1930 पर शिकायत कर सकते हैं।", "The agent can charge at most Rs 30,000 plus GST.", "The employer must pay."]) assert.ok(!Words.tellsToPay(t), t);
});

test("one bad line is left out, and the checked ones are still shown", async () => {
  FakeClient.replies.calculate_limit = { ...LIMIT, currency: "INR", asked: 80000 };
  const c = fresh(); c.say("80,000 रुपये"); await asked(c, FEE);
  FakeClient.replies.calculate_limit = LIMIT;
  const bad = point({ quote: "Ministry of External Affairs, phone 1800 11 3090", hi: "यह एजेंट ठग है।" });
  const r = c.showAnswer({ summary_hi: "Before You Pay", summary_en: "Before You Pay", points: [point({}), bad, point({ hi: "हद 35,400 रुपये है।", en: "The limit is Rs 35,400." })] });
  assert.equal(r.ok, true, r.reason);
  assert.equal(c.answer.points.length, 2); assert.doesNotMatch(JSON.stringify(c.answer), /ठग है/);
  assert.match(c.answer.summary.hi, /44,600/);
  assert.equal(fresh().showAnswer({ ...HI, points: [point({}), point({})] }).ok, false, "nothing is shown before a site answers");
});
