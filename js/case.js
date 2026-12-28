// One person's errand: what they said, what they allowed, what the sites answered.
// It has no page and no AI in it, so tests can run all of it.
import { Amounts } from "./amounts.js";
import { Helpers } from "./helpers.js";
import { Words } from "./words.js";

/**
 * Keeps the state of one errand and enforces the rules the AI must not be trusted with:
 * consent for each site, verdicts read by code, and answers checked against their source.
 */
export class Case extends EventTarget {
  static MAX_SITES = 3;
  static MAX_READ = 14000;
  static RANK = { info: 0, unproven: 1, careful: 2, stop: 3 };
  static HEADLINES = {
    unproven: { hi: "पक्का नहीं कह सकते। ठगी का निशान नहीं मिला, पर यह असली होने का सबूत नहीं है।", en: "Not proven. No sign of fraud was found, but that does not prove it is real." },
    info: { hi: "यह जानकारी मिली।", en: "Here is what we found." },
  };

  constructor(helpers) {
    super();
    this.helpers = helpers;
    this.reset();
  }

  reset() {
    this.said = [];
    this.results = [];
    this.question = null;
    this.asked = new Set();
    this.needless = false;
    this.doubted = new Set();
    this.answer = null;
    this.approved = null;
    this.changed("reset");
  }

  changed(what) { this.dispatchEvent(new CustomEvent("change", { detail: what })); }

  /**
   * Record what the person said, with private details hidden. An open question makes it an
   * answer, so it is never sent to a site as part of their message.
   *
   * :return: The text for the agent.
   */
  say(raw) {
    const { text, hidden } = Words.mask(raw);
    const question = this.question;
    this.said.push({ text, hidden, question });
    this.question = null;
    this.answer = null;
    this.changed("said");
    const amounts = Amounts.find(text);
    const told = amounts.length ? `${text}\n(Amounts in this, in digits: ${amounts.join(", ")})` : text;
    return question ? `Your question was: "${question.en}" My answer: ${told}` : told;
  }

  /** The person's own message, without their answers to questions. */
  message() { return this.said.filter((s) => !s.question).map((s) => s.text).join("\n"); }

  /** Everything the person said. */
  words() { return this.said.map((s) => s.text).join("\n"); }

  /**
   * Put one question on the screen. The next thing the person says answers it.
   */
  showQuestion({ helper, field, hi, en, choices = [] }) {
    const site = this.helpers.byId.get(helper);
    if (!site) return { ok: false, reason: `There is no helper "${helper}".` };
    if (!site.schema?.required?.includes(field)) return { ok: false, reason: `${helper} does not require "${field}", so do not ask for it. If nothing required is missing, call website_ask_helpers.` };
    this.needless = Boolean(site.assume?.[field]);
    if (this.needless) return { ok: false, reason: site.assume[field] === "@message" ? `The person's own words are the "${field}". Fill it in as how_to_use says and call website_ask_helpers.` : `Do not ask for "${field}". Send ${site.assume[field]} unless the person said otherwise.` };
    if (this.asked.has(`${helper}.${field}`)) return { ok: false, reason: "The person was already asked this. Use what they said, or choose helpers that do not need it." };
    const label = site.known ? site.fields?.[field] : null;
    if (!label && !/[\u0900-\u097F]/.test(hi)) return { ok: false, reason: "hi must be in Hindi, in Devanagari letters." };
    this.asked.add(`${helper}.${field}`);
    // For the listed sites, the page's own Hindi question and buttons replace the AI's.
    const known = label?.values;
    this.question = { hi: label ? `${label.hi}?` : hi, en: label ? `${label.en}?` : en, choices: known ? Object.entries(known).map(([code, label]) => ({ hi: label, en: code })) : choices };
    this.changed("question");
    return { ok: true, note: "The question is on the screen. End your turn now with an empty or very short reply." };
  }

  /** Put a question of the page's own on the screen. */
  ask(question) {
    this.question = question;
    this.changed("question");
  }

  /**
   * Work out what a request to some sites would send. Contacts nobody.
   *
   * :param asks: [{helper, values: [{field, value}]}].
   * :return: {ok, plans} or {ok: false, reason}.
   */
  plan(asks) {
    if (!this.said.length) return { ok: false, reason: "The person has not said anything yet." };
    const plans = [];
    for (const ask of asks) {
      if (plans.some((p) => p.helper.id === ask.helper)) return { ok: false, reason: `${ask.helper} is listed twice.` };
      const given = new Set(ask.values.map((v) => v.field));
      const assumed = Object.entries(this.helpers.byId.get(ask.helper)?.assume || {}).filter(([field, value]) => value !== "@message" && !given.has(field)).map(([field, value]) => ({ field, value }));
      const checked = this.helpers.check(ask.helper, [...ask.values, ...assumed].map((v) => (v.value === "@message" ? { ...v, value: this.message() || this.words() } : v)), this.words());
      if (!checked.ok) return checked;
      const wrong = this.doubtAmount(checked);
      if (wrong) return wrong;
      // Read as English, a Hindi offer would show "no warning signs", which is dangerous.
      if (checked.helper.reads_english_only && /[\u0900-\u097F]/.test(checked.args.text)) return { ok: false, reason: `${ask.helper} cannot read Hindi. Put a faithful English translation of everything the person said in text.` };
      plans.push(checked);
    }
    return { ok: true, plans };
  }

  /**
   * Question an amount that the person did not say. The AI may insist, because it may have
   * added two amounts, and then the permission card marks the amount as the AI's reading.
   */
  doubtAmount({ helper, args }) {
    if (helper.id !== "fee_limit" || this.doubted.has(args.asked)) return null;
    const said = [...new Set([...Amounts.find(this.words()), ...Words.numbers(this.words()).map(Number).filter((n) => n >= 1000)])];
    if (!said.length || said.includes(args.asked)) return null;
    this.doubted.add(args.asked);
    return { ok: false, reason: `The person did not say ${args.asked}. The amounts they said: ${said.join(", ")}. Use the fee from these in every helper.` };
  }

  /** Remember which sites the person allowed, for exactly this request and only once. */
  approve(asks, ids) { this.approved = { key: JSON.stringify(asks), ids: new Set(ids) }; }

  /**
   * Contact the sites the person allowed, all at once. The agent that called this gets only
   * a status for each. The answers wait here for the reader agent.
   */
  async askHelpers(asks) {
    const approved = this.approved;
    this.approved = null;
    if (!approved || approved.key !== JSON.stringify(asks)) return { ok: false, reason: "The person has not allowed this request." };
    const planned = this.plan(asks);
    if (!planned.ok) return planned;
    const errand = this.said;
    this.answer = null;
    const rows = planned.plans.map((plan) => {
      if (!approved.ids.has(plan.helper.id)) return { helper: plan.helper.id, status: "not_allowed" };
      const row = { id: `r${this.results.length + 1}`, helper: plan.helper, sending: plan.sending, args: plan.args, status: "asking" };
      this.results.push(row);
      return row;
    });
    this.changed("asking");
    await Promise.all(rows.filter((r) => r.id).map(async (row) => {
      const reply = await this.helpers.ask(row.helper, row.args);
      if (this.said !== errand) return; // The person started again.
      Object.assign(row, { status: reply.ok ? "answered" : "no_answer", result: reply.result, reason: reply.reason, ms: reply.ms });
      row.reading = Words.withoutLinks(reply.result);
      row.verdict = reply.ok ? Helpers.verdict(row.helper, reply.result) : null;
      this.changed("answered");
    }));
    return { ok: true, sites: rows.map((r) => ({ helper: r.helper.id || r.helper, status: r.status, ...(r.id ? { result_id: r.id } : {}) })) };
  }

  answered() { return this.results.filter((r) => r.status === "answered"); }

  /** The strongest warning any site gave. One site's "no signs" never cancels it. */
  verdict() {
    let top = null;
    for (const r of this.answered()) if (!top || Case.RANK[r.verdict.level] > Case.RANK[top.level]) top = r.verdict;
    return top || { level: "info" };
  }

  /** What the reader agent reads: the sites' own words. */
  readResults() {
    if (!this.results.length) return { ok: false, reason: "No site has been asked yet." };
    return {
      ok: true,
      person_said: this.words(),
      verdict_shown_by_page: this.verdict().level,
      results: this.results.map((r) => {
        const text = r.result ? JSON.stringify(r.reading) : "";
        return {
          result_id: r.id, site: r.helper.site, status: r.status,
          ...(r.reason ? { reason: r.reason } : {}),
          ...(r.result ? (text.length > Case.MAX_READ ? { answer_text: text.slice(0, Case.MAX_READ), cut: true } : { answer: r.reading }) : {}),
        };
      }),
    };
  }

  /**
   * Put the answer on the screen, after checking every line against the site it came from.
   *
   * :param answer: {summary_hi, summary_en, points: [{kind, result_id, quote, hi, en}]}.
   */
  showAnswer({ summary_hi, summary_en, points }) {
    const refuse = (reason) => ({ ok: false, reason });
    summary_hi = Words.corrected(summary_hi);
    points = points.map((p) => ({ ...p, hi: Words.corrected(p.hi) }));
    points = points.filter((p) => !Words.tellsToPay(p.en) && !Words.tellsToPay(p.hi));
    if (!points.length || Words.tellsToPay(summary_en) || Words.tellsToPay(summary_hi)) return refuse("This page never tells anyone to send money. If the agent demands it, say that the agent demands it. Say what the person should do instead.");
    // Below a warning to stop, a line on how to pay would read as permission to pay.
    if (this.verdict().level === "stop") {
      points = points.filter((p) => !Words.howToPay(p.en) && !Words.howToPay(p.hi));
      if (!points.length || Words.howToPay(summary_en) || Words.howToPay(summary_hi)) return refuse("The page tells the person to stop, so do not explain how to pay. Say why to stop and what to do now.");
    }
    if ((summary_en.match(/[A-Za-z]+/g) || []).length < 3 || this.results.some((r) => r.helper.site === summary_en.trim())) return refuse("summary_en must say the same as summary_hi, in a full English sentence.");
    const done = this.answered();
    if (!done.length) return refuse("No site has answered, so there is nothing to show.");
    const everything = `${this.words()}\n${done.map((r) => Words.flatten(r.result).join("\n")).join("\n")}`;
    const lines = [["summary", summary_hi, summary_en, everything]];
    for (const [i, p] of points.entries()) {
      const row = done.find((r) => r.id === p.result_id);
      if (!row) return refuse(`Point ${i + 1}: ${p.result_id} is not an answered result.`);
      const source = Words.flatten(row.result).join("\n");
      if (!Words.hasQuote(p.quote, source)) return refuse(`Point ${i + 1}: the quote is not in ${p.result_id}. Copy a sentence from it exactly.`);
      lines.push([`Point ${i + 1}`, p.hi, p.en, `${source}\n${this.words()}`]);
    }
    for (const [name, hi, en, source] of lines) {
      if (!/[\u0900-\u097F]/.test(hi)) return refuse(`${name}: the hi text must be in Hindi, in Devanagari letters.`);
      const english = Words.englishIn(hi);
      if (english.length) return refuse(`${name}: the hi text has the English word "${english[0]}". Write it in everyday Hindi, in Devanagari.`);
      const stray = [...Words.strayNumbers(hi, source), ...Words.strayNumbers(en, source)];
      if (stray.length) return refuse(`${name}: ${stray[0]} is not in the source. Copy numbers exactly, in full digits.`);
      if (Words.claimsRegistration(hi) || Words.claimsRegistration(en)) return refuse(`${name}: no site checked whether this agent is registered or licensed. Say how to check it instead.`);
      if (Words.includesGst(hi) || Words.includesGst(en)) return refuse(`${name}: the limit is Rs 30,000 plus GST, which makes Rs 35,400. Do not say GST is included in 30,000.`);
      if (Words.vouches(hi) || Words.vouches(en)) return refuse(`${name}: never say that something is safe, real or genuine. No site can prove that.`);
    }
    this.answer = this.buildAnswer({ summary: { hi: summary_hi, en: summary_en }, points: points.map((p) => ({ ...p, site: done.find((r) => r.id === p.result_id).helper.site })) });
    this.changed("answer");
    return { ok: true, note: "The answer is on the screen. Reply only: shown." };
  }

  buildAnswer({ summary = null, points = [] }) {
    const verdict = this.verdict();
    const links = [];
    for (const r of this.answered()) for (const l of Helpers.links(r.helper, r.result)) if (!links.some((x) => x.href === l.href)) links.push({ ...l, site: r.helper.site });
    return {
      level: verdict.level,
      headline: verdict.hi ? { hi: verdict.hi, en: verdict.en } : Case.HEADLINES[verdict.level],
      summary, points, links, fee: this.fee(),
    };
  }

  /** The legal limit and the amount asked, straight from the site's own figures. */
  fee() {
    const r = this.answered().find((x) => x.helper.id === "fee_limit")?.result;
    return r?.currency === "INR" && r.limit > 0 && r.asked > 0 ? { limit: r.limit, asked: r.asked } : null;
  }

  /**
   * When the AI showed nothing usable, still give the sites' verdicts and links. Code alone
   * writes this.
   */
  fallback() {
    if (this.answer || this.question || !this.answered().length) return false;
    this.answer = { ...this.buildAnswer({}), plain: true };
    this.changed("answer");
    return true;
  }
}
