// The page: draws the errand's state and passes what the person says to the agents.
import directory from "../data/helpers.js";
import schemas from "../data/schemas.js";
import { Case } from "./case.js";
import { Helpers } from "./helpers.js";
import { OwnKey } from "./own-key.js";
import { SettingsWords } from "./settings-words.js";
import { Voice } from "./voice.js";
import { Example } from "./example.js";

const $ = (s) => document.querySelector(s);
/** Make an element. Text goes in as text, never as HTML. */
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k !== null && k !== undefined)); return e; };
/** Hindi, with English below it when the person asked for English. */
const both = (hi, en) => { const f = document.createDocumentFragment(); f.append(hi); if (en) { const i = el("i", {}, en); i.lang = "en"; f.append(i); } return f; };

/**
 * Connects the case, the agents and the page. Importing it touches no page.
 */
export class App {
  static case = new Case(new Helpers(directory, schemas));
  static engine = null;
  static busy = false;
  static message = null;
  static consent = null;
  static example = null;
  static spoke = false;
  static slow = false;

  static start() {
    App.case.addEventListener("change", (e) => App.draw(e.detail));
    $("#tell").addEventListener("submit", (e) => { e.preventDefault(); App.tell($("#words").value); });
    $("#words").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); App.tell($("#words").value); } });
    $("#example").addEventListener("click", () => App.startExample());
    $("#again").addEventListener("click", () => { App.again(); scrollTo(0, 0); $("#words").focus({ preventScroll: true }); });
    $("#add").addEventListener("submit", (e) => { e.preventDefault(); App.addSite($("#address").value); });
    App.english(localStorage.getItem("english") ? localStorage.getItem("english") === "yes" : !navigator.language.startsWith("hi"));
    $("#lang").addEventListener("click", () => { const on = !document.body.classList.contains("en"); localStorage.setItem("english", on ? "yes" : "no"); App.english(on); });
    App.offerMic();
    const sites = new Map();
    for (const h of directory.helpers) sites.set(h.base, [...(sites.get(h.base) || []), h]);
    $("#sites").append(...[...sites].map(([base, hs]) => el("li", {}, el("a", { href: base, target: "_blank", rel: "noopener noreferrer" }, hs[0].site), el("div", {}, both(`${hs[0].hi}।`, hs[0].what)))));
    App.draw("start");
  }

  static english(on) { document.body.classList.toggle("en", on); $("#lang").setAttribute("aria-checked", String(on)); SettingsWords.show(!on); }

  static needsKey() { const e = App.engine; return !e || (!e.mockLLM && !e.publisherFundedLLM && (!e.byokKey || e.byokKey === "demo")); }

  /** Say whose AI key is in use, and how to change it. */
  static showKeyInUse() {
    const developer = App.engine.publisherFundedLLM;
    const own = !developer && !App.needsKey();
    const settings = () => { $("#ai").open = true; $("#ai").scrollIntoView({ behavior: "smooth" }); };
    $("#key-line").hidden = !developer && !own;
    $("#key-line").replaceChildren(developer
      ? both("यह पेज अभी इसे बनाने वाले की AI key से चल रहा है। आपको कुछ नहीं करना।", "This page is using the developer's AI key, so you don't need one.")
      : both("इस टैब में आपकी अपनी AI key चल रही है।", "This tab is using your own AI key."),
    el("button", { type: "button", className: "plain", onclick: settings }, el("span", {}, both("अपनी key लगाइए या बदलिए", "Use or change your own key"))));
    $("#assistant-status").replaceChildren(...(developer
      ? [both("यह पेज अभी इसे बनाने वाले की AI key से चल रहा है। चाहें तो अपनी key लगाइए: उसे नीचे डालकर “सहेजकर शुरू कीजिए” दबाइए। आपकी key सिर्फ़ इस टैब में रहती है और टैब बंद करने पर मिट जाती है।", "This page is using the developer's AI key. You can use your own instead: paste it below and select Save and start. Your key is kept for this tab only and is deleted when you close the tab.")]
      : own
        ? [both("इस टैब में आपकी अपनी AI key चल रही है। टैब बंद करने पर वह मिट जाती है।", "This tab is using your own AI key. It is deleted when you close the tab."), el("button", { type: "button", onclick: () => OwnKey.remove() }, el("span", {}, both("मेरी key अभी हटाइए", "Remove my key now")))]
        : [both("अपना सवाल पूछने के लिए नीचे किसी AI कंपनी की key डालिए। वह सिर्फ़ इस टैब में रहती है और टैब बंद करने पर मिट जाती है।", "To ask your own question, paste an AI provider key below. It is kept for this tab only and is deleted when you close the tab.")]));
  }

  /** Take what the person said or tapped, and run one turn. */
  static async tell(raw) {
    const text = raw.trim();
    if (!text || App.busy) return;
    if (!App.example && App.needsKey()) {
      App.show(App.heading("पहले AI से जोड़ना होगा", "Connect an AI provider first"),
        el("p", { className: "sum" }, both("इसके बिना हम आपकी बात नहीं समझ सकते। उदाहरण बिना AI के भी चलता है।", "Without it we can't understand your message. The example works without one.")),
        el("div", { className: "row" }, el("button", { type: "button", className: "go", onclick: () => { $("#ai").open = true; $("#ai").scrollIntoView({ behavior: "smooth" }); $("#ns-key")?.focus({ preventScroll: true }); } }, both("सेटिंग खोलिए", "Open settings"))));
      return;
    }
    App.stopListening?.();
    Voice.quiet();
    App.busy = true; App.message = null;
    const forAgent = App.case.say(text);
    $("#words").value = "";
    App.lock();
    try {
      if (App.example) await App.example.next();
      else {
        App.case.needless = false;
        let { text: reply } = await App.engine.runTurn(forAgent);
        // Sometimes the AI gives up after the page refuses a needless question. Send it back once.
        if (App.case.needless && !App.case.answer && !App.case.question && !App.case.results.length) ({ text: reply } = await App.engine.runTurn("I have told you everything I know. Check it with what I said."));
        // The guide's words matter only when no question and no answer reached the screen.
        if (!App.case.answer && !App.case.question && !App.case.fallback()) App.message = [reply?.trim() ? el("p", {}, reply.trim()) : App.heading("जवाब नहीं मिला। फिर से कोशिश कीजिए।", "No answer came. Please try again.")];
      }
    } catch (error) {
      if (!App.case.fallback()) App.message = App.problem(String(error.message || error));
    } finally {
      App.busy = false; App.slow = false; App.consent = null;
      App.lock(); App.draw("done");
    }
  }

  static problem(reason) {
    if (reason.includes("Today's free AI allowance")) return [App.heading("आज का मुफ़्त AI ख़त्म हो गया। कल फिर पूछिए, या अपनी key लगाइए।", "Today's free AI allowance is used up. Try again tomorrow, or use your own key."), el("p", { className: "sum" }, both("उदाहरण अब भी चलता है।", "The example still works."))];
    return [App.heading("जवाब नहीं आ सका। थोड़ी देर बाद फिर पूछिए।", "We couldn't get an answer. Try again in a few minutes."), el("p", { className: "note" }, both("", reason.slice(0, 200)))];
  }

  static show(...nodes) { App.message = nodes; App.draw("message"); }

  static lock() { for (const id of ["#send", "#words", "#mic", "#example"]) $(id).disabled = App.busy; }

  static startExample() {
    App.again();
    App.example = new Example(App.case, (asks) => App.askPermission(asks));
    App.tell(Example.OFFER);
  }

  static again() {
    if (App.busy) return;
    Voice.quiet();
    App.example = null; App.message = null;
    App.engine?.resetHistory();
    App.case.reset();
  }

  /**
   * Show which sites would be asked and exactly what each would get. Nothing has been sent.
   *
   * :return: A promise of true when the person allowed at least one site.
   */
  static askPermission(asks) {
    const planned = App.case.plan(asks);
    if (!planned.ok) throw new Error(planned.reason);
    return new Promise((resolve) => {
      App.consent = { plans: planned.plans, finish: (ids) => { App.consent = null; if (ids.length) App.case.approve(asks, ids); App.draw("consented"); resolve(ids.length > 0); } };
      App.draw("consent");
    });
  }

  static draw(what) {
    const c = App.case;
    const started = c.said.length > 0;
    document.body.classList.toggle("busy", started);
    $("#hello").hidden = started;
    App.put("#said", started ? JSON.stringify([c.said, App.busy]) : "", () => [App.saidCard()]);

    const wait = App.busy && !App.consent && !c.answer && !c.question;
    const view = App.consent || c.answer || c.question || App.message || (wait ? `wait ${c.results.map((r) => r.status)} ${App.slow}` : "");
    App.put("#now", view, () => [App.consent ? App.consentCard() : c.answer ? App.answerCard(c.answer) : c.question ? App.questionCard(c.question) : App.message ? el("div", { className: "sheet card" }, ...App.message) : App.waitCard()]);

    $("#example").hidden = started;
    $("#again").hidden = !started || App.busy;
    $("#tell").hidden = App.busy || Boolean(App.example);
    const [hi, en] = c.question ? ["या अपना जवाब यहाँ दीजिए", "Or give your answer here"] : started ? ["और कुछ बताना या पूछना है?", "Anything else to say or ask?"] : ["क्या हुआ, यहाँ बोलिए या लिखिए", "Say, type or paste what happened, in Hindi or English"];
    $("#tell-hi").textContent = hi; $("#tell-en").textContent = en;

    if (["said", "asking", "consent", "question", "answer", "message"].includes(what)) {
      const card = $("#now .card");
      card?.querySelector("h2")?.focus({ preventScroll: true });
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (card) scrollTo({ top: Math.max(0, card.getBoundingClientRect().top + scrollY - 20), behavior: calm ? "auto" : "smooth" });
      if (App.spoke && ["consent", "question", "answer"].includes(what)) Voice.say(what === "consent" ? "क्या इनसे पूछ लें? नीचे देखिए क्या भेजा जाएगा।" : what === "question" ? c.question.hi : App.aloud(c.answer));
    }
  }

  /** Redraw one part of the page, only when what it shows has changed. */
  static put(where, view, build) {
    const box = $(where);
    if (box.view === view) return;
    const first = !box.firstChild || typeof view !== "string";
    box.view = view;
    box.replaceChildren(...(view ? build() : []));
    if (first) box.querySelectorAll(".card, .mark").forEach((n) => n.classList.add("new"));
  }

  /** The person's words as a posted letter, with today's postmark. */
  static saidCard() {
    const c = App.case;
    const day = new Intl.DateTimeFormat("hi-IN", { day: "numeric", month: "short" }).formatToParts(new Date());
    const part = (type) => day.find((p) => p.type === type)?.value || "";
    const art = document.createElement("div");
    art.innerHTML = '<svg class="postage" viewBox="0 0 62 74"><rect width="62" height="74" fill="#ffb21a"/><rect class="holes" width="62" height="74"/><g transform="translate(13 17) scale(1.15)"><path d="M9 28c0-7 13-6 13-12S14 12 14 8"/><circle cx="14" cy="5" r="3.4"/></g></svg><svg class="mark" viewBox="0 0 78 78"><circle cx="39" cy="39" r="36"/><circle cx="39" cy="39" r="29"/><text x="39" y="38"></text><text x="39" y="54"></text></svg>';
    art.setAttribute("aria-hidden", "true");
    const [d, m] = art.querySelectorAll("text"); d.textContent = part("day"); m.textContent = part("month");
    return el("div", {}, el("div", { className: "sheet" }, art, ...c.said.map((s) => el("div", { className: "said" },
      el("small", {}, both(s.question ? s.question.hi : "आपने कहा", s.question ? s.question.en : "You said")), el("b", {}, s.text),
      s.hidden ? el("small", {}, both("निजी नंबर छिपा दिए गए हैं", "Private numbers were hidden")) : null))),
    App.example ? el("p", { className: "note" }, both("यह उदाहरण है। AI की बातें पहले से लिखी हैं। साइटों के जवाब अभी, सच में आते हैं।", "This is an example. The AI's lines were written beforehand. The sites are asked live, now.")) : null);
  }

  static heading(hi, en) { return el("h2", { tabIndex: -1 }, both(hi, en)); }

  static listenButton(text) {
    const b = el("button", { type: "button", className: "hear", onclick: () => Voice.say(text) });
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3Zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4ZM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6Z"/></svg>';
    b.append(el("span", {}, both("सुनिए", "Listen")));
    return b;
  }

  static questionCard(q) {
    return el("div", { className: "sheet card" }, App.heading(q.hi, q.en),
      el("div", { className: "choices" }, ...q.choices.map((ch) => el("button", { type: "button", onclick: () => App.tell(ch.hi) }, both(ch.hi, ch.en)))));
  }

  static consentCard() {
    const { plans, finish } = App.consent;
    const boxes = plans.map((p) => el("input", { type: "checkbox", checked: true, value: p.helper.id }));
    const yes = el("button", { type: "button", className: "big go", onclick: () => finish(boxes.filter((b) => b.checked).map((b) => b.value)) }, both("हाँ, पूछिए", "Yes, ask them"));
    for (const b of boxes) b.addEventListener("change", () => { yes.disabled = !boxes.some((x) => x.checked); });
    return el("div", { className: "sheet card" }, App.heading("क्या इनसे पूछ लें?", "Can we ask these sites?"),
      ...plans.map((p, i) => el("div", { className: "ask" },
        el("label", {}, boxes[i], el("span", {}, p.helper.site, el("span", { className: "host" }, new URL(p.helper.base).host))),
        el("p", {}, both(p.helper.hi, p.helper.what)),
        p.helper.known ? null : el("p", { className: "warn" }, both("यह साइट आपने जोड़ी है। हमने इसे जाँचा नहीं है।", "You added this site. We have not checked it.")),
        el("dl", { className: "sends" }, ...p.sending.map((s) => el("div", { className: s.shown.length > 40 ? "long" : "" }, el("dt", {}, both(s.hi, s.en)), el("dd", {}, s.shown, s.from === "read" ? " *" : null, s.code ? el("i", {}, s.code) : null)))))),
      el("p", { className: "note" }, both("सिर्फ़ यही भेजा जाएगा। * वाली बात AI ने समझी है। ग़लत हो तो “नहीं” दबाइए।", "Only this will be sent. The AI worked out the parts marked *. If one is wrong, press No.")),
      el("div", { className: "row" }, yes, el("button", { type: "button", className: "big", onclick: () => finish([]) }, both("नहीं", "No"))));
  }

  /** Say why nothing is moving while the AI provider makes us wait. */
  static waiting(seconds) {
    App.slow = seconds > 2;
    App.draw("waiting");
  }

  static waitCard() {
    const rows = App.case.results;
    const trip = () => el("div", {}, el("div", { className: "trip" }), App.slow ? el("p", { className: "note" }, both("AI ने थोड़ा रुकने को कहा है। आधा मिनट लग सकता है। पेज खुला रखिए।", "The AI provider asked us to wait. This can take half a minute. Keep the page open.")) : null);
    const all = rows.every((r) => r.status !== "asking");
    const state = { asking: ["पूछ रहे हैं…", "Asking…"], answered: ["जवाब आ गया", "Answered"], no_answer: ["जवाब नहीं मिला", "No answer"] };
    if (!rows.length) return el("div", { className: "sheet card" }, App.heading("आपकी बात पढ़ रहे हैं", "Reading what you said"), trip());
    return el("div", { className: "sheet card" }, all ? App.heading("आसान हिंदी में लिख रहे हैं", "Putting it into simple Hindi") : App.heading("चिट्ठी भेज दी, जवाब आ रहे हैं", "Letter sent. Replies are on the way"), trip(), el("ul", { className: "waits" }, ...rows.map((r) => el("li", {}, el("span", {}, r.helper.site), el("span", {}, both(...state[r.status]))))));
  }

  static answerCard(a) {
    const group = (kind, hi, en) => {
      const list = a.points.filter((p) => p.kind === kind);
      return list.length ? [el("h3", {}, both(hi, en)), el("ul", { className: "points" }, ...list.map((p) => el("li", {}, both(p.hi, p.en),
        el("details", {}, el("summary", {}, both(`${p.site} के असली शब्द`, `${p.site}'s own words`)), el("blockquote", {}, p.quote)))))] : [];
    };
    const silent = App.case.results.filter((r) => r.status === "no_answer");
    return el("article", { className: `sheet card answer ${a.level}` },
      App.verdict(a),
      el("div", {},
        a.note ? el("p", { className: "note own" }, both(a.note.hi, a.note.en)) : null,
        a.summary ? el("p", { className: "sum" }, both(a.summary.hi, a.summary.en)) : null,
        a.fee ? App.feeBars(a.fee) : null,
        a.plain ? el("p", {}, both("पूरा जवाब हिंदी में नहीं लिखा जा सका। नीचे के लिंक देखिए।", "The full answer could not be written in Hindi. The sites' own links are below.")) : null,
        App.listenButton(App.aloud(a)),
        ...group("reason", "ऐसा क्यों", "Why"), ...group("step", "अब क्या करें", "What to do now"),
        ...(a.links.length ? [el("h3", {}, both("सरकारी पन्ने और स्रोत", "Official pages and sources")), el("ul", { className: "links" }, ...a.links.map((l) => el("li", {}, el("a", { href: l.href, target: "_blank", rel: "noopener noreferrer" }, l.name))))] : []),
        ...silent.map((r) => el("p", { className: "note" }, both(`${r.helper.site} से जवाब नहीं मिला।`, `${r.helper.site} gave no answer. ${r.reason}`)))));
  }

  /** The first sentence of the headline is the stamp. The rest is the heading beside it. */
  static verdict(a) {
    const [hi, ...restHi] = a.headline.hi.split("। "), [en, ...restEn] = a.headline.en.split(". ");
    const word = hi.replace("।", "");
    return el("h2", { className: "verdict", tabIndex: -1 }, el("span", { className: word.length > 10 ? "word lengthy" : "word" }, both(word, en.replace(/\.$/, ""))), restHi.length ? el("span", {}, both(restHi.join("। "), restEn.join(". "))) : null);
  }

  static feeBars({ limit, asked }) {
    const rupees = (n) => `₹${n.toLocaleString("en-IN")}`;
    const bar = (hi, en, n, name) => { const d = el("div", { className: name }, el("span", {}, el("span", {}, both(hi, en)), el("b", {}, rupees(n)))); d.style.setProperty("--w", `${Math.round((n / Math.max(limit, asked)) * 100)}%`); return d; };
    return el("div", { className: "fee" }, bar("क़ानूनी हद", "Legal limit", limit, "limit"), bar("आपसे माँगे", "They asked you for", asked, asked > limit ? "asked" : ""));
  }

  static aloud(a) { return [a.headline.hi, a.note?.hi, a.summary?.hi, ...a.points.map((p) => p.hi)].filter(Boolean).join("\n"); }

  /** Show the microphone when the server or the browser can turn speech into text. */
  static async offerMic() {
    try { Voice.server = (await (await fetch("agent-manifest.json")).json()).llm_router.publisher_funded === true; } catch { /* use the browser's own */ }
    if (!Voice.canListen()) return;
    $("#mic").hidden = false;
    $("#mic").addEventListener("click", () => App.listen());
    App.speakIn();
  }

  /** Let the person choose the language they speak, and remember it. */
  static speakIn() {
    $("#speak-in").hidden = false;
    for (const choice of document.querySelectorAll("#speak-in input")) {
      choice.checked = choice.value === (localStorage.getItem("speak") || "hi-IN");
      choice.addEventListener("change", () => { localStorage.setItem("speak", choice.value); App.stopListening?.(); });
    }
  }

  static VOICE_PROBLEMS = {
    blocked: ["माइक बंद है। ब्राउज़र में इस साइट को माइक की इजाज़त दीजिए, या लिखिए।", "The microphone is off. Allow it for this site in your browser, or type."],
    silent: ["कुछ सुनाई नहीं दिया। माइक के पास आकर फिर बोलिए।", "We heard nothing. Speak closer to the microphone and try again."],
    busy: ["अभी बहुत लोग बोल रहे हैं। थोड़ी देर बाद बोलिए, या लिखिए।", "Speech is busy right now. Try again in a few minutes, or type."],
    failed: ["आवाज़ को लिख नहीं पाए। फिर बोलिए या लिखिए।", "We couldn't turn your speech into text. Try again, or type."],
  };

  static listen() {
    if (App.stopListening) { App.stopListening(); return; }
    Voice.quiet();
    const note = $("#mic-note");
    const before = $("#words").value.trim();
    const button = (on, hi, en) => { $("#mic").classList.toggle("on", on); $("#mic-text").textContent = hi; $("#mic-en").textContent = en; };
    note.hidden = false;
    note.replaceChildren(Voice.canRecord()
      ? both("बोलिए। बात पूरी हो जाए तो “हो गया” दबाइए। आवाज़ लिखने के लिए AI कंपनी Groq को जाती है, इसलिए नाम, फ़ोन नंबर या OTP मत बोलिए।", "Listening. Press Done when you finish. Your voice goes to the AI company Groq to be written down, so do not say names, phone numbers or OTPs.")
      : both("बोलिए। आपका ब्राउज़र आवाज़ को लिखने के लिए अपनी कंपनी को भेज सकता है।", "Listening. Your browser may send the sound to its maker to turn it into text."));
    button(true, "हो गया", "Done");
    App.spoke = true;
    App.stopListening = Voice.listen({
      lang: $("#speak-in input:checked").value,
      onText: (t) => { $("#words").value = [before, t].filter(Boolean).join(" "); },
      onWriting: () => { button(false, "लिख रहे हैं…", "Writing…"); $("#mic").disabled = true; },
      onEnd: (problem) => {
        App.stopListening = null;
        $("#mic").disabled = App.busy;
        button(false, "बोलिए", "Speak");
        note.hidden = !problem;
        if (problem) note.replaceChildren(both(...App.VOICE_PROBLEMS[problem]));
      },
    });
  }

  static async addSite(address) {
    const out = $("#added");
    out.replaceChildren(both("देख रहे हैं…", "Looking…"));
    const r = await App.case.helpers.addSite(address);
    out.replaceChildren(r.ok ? both(`${r.site} जुड़ गई।`, `${r.site} added, with ${r.added.length} functions it shares. We ask it only if you allow it.`) : both("यह साइट नहीं जुड़ सकी।", r.reason));
  }
}
