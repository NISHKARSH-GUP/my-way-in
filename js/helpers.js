// The directory of real agentic sites, and the one place that contacts them.
import { ActionBridgeClient } from "../runtime/action-transport.js";
import { Amounts } from "./amounts.js";
import { Words } from "./words.js";

/**
 * Knows which outside sites can help, checks what would be sent to them, and calls them.
 *
 * The saved directory lets the agent choose without contacting anyone. A site is contacted
 * only by ask() or addSite(), which the page calls after the person agrees.
 */
export class Helpers {
  static CONNECT_MS = 10000;
  static ANSWER_MS = 20000;
  static MAX_REPLY_CHARS = 60000;

  /**
   * :param directory: The list in data/helpers.js.
   * :param schemas: The input schemas saved with it, by helper id.
   * :param Client: The bridge client class, replaced in tests.
   */
  constructor(directory, schemas, Client = ActionBridgeClient) {
    this.Client = Client;
    this.checked = directory.checked;
    this.byId = new Map();
    for (const h of directory.helpers) this.byId.set(h.id, { ...h, schema: schemas[h.id], known: true });
  }

  /**
   * Describe the helpers for one topic, in the short form the agent reads.
   */
  list(topic = "all") {
    const out = [];
    for (const h of this.byId.values()) {
      if (topic !== "all" && h.known && !h.topics.includes(topic)) continue;
      const required = new Set(h.schema?.required || []);
      out.push({
        helper: h.id, site: h.site, what: h.what, how_to_use: h.use,
        // One short line for each input. The person's free AI plan pays for every word.
        inputs: Object.entries(h.schema?.properties || {}).map(([field, s]) =>
          `${field} (${h.assume?.[field] === "@message" ? "you fill this from what the person said, never ask for it" : h.assume?.[field] ? `${h.assume[field]} unless the person said otherwise` : required.has(field) ? "required" : "optional"}, ${s.enum ? `one of ${s.enum.join(" ")}` : s.type})${h.known && h.fields?.[field] ? "" : `: ${String(s.description || "").slice(0, 160)}`}`),
      });
    }
    return out;
  }

  /**
   * Turn the agent's list of field and value texts into typed arguments, or say what is
   * wrong. Changes and contacts nothing.
   *
   * :param id: The helper's id.
   * :param values: [{field, value}], every value as text.
   * :param words: Everything the person said, already masked.
   * :return: {ok, helper, args, sending} or {ok: false, reason}.
   */
  check(id, values, words) {
    const helper = this.byId.get(id);
    if (!helper) return { ok: false, reason: `There is no helper "${id}". Use an id from website_find_helpers.` };
    const props = helper.schema?.properties || {};
    const args = {};
    const sending = [];
    for (const { field, value } of values) {
      const s = props[field];
      if (!s) return { ok: false, reason: `${id} has no field "${field}". Its fields: ${Object.keys(props).join(", ")}.` };
      const text = value === "@message" ? words : Words.mask(value).text;
      let typed = text.trim();
      if (!typed) return { ok: false, reason: `${id}.${field} is empty. Leave the field out, or ask the person.` };
      if (s.type === "number" || s.type === "integer") {
        typed = Number(Words.asciiDigits(typed).replace(/[,\s₹]/g, ""));
        if (!Number.isFinite(typed) || (s.type === "integer" && !Number.isInteger(typed))) return { ok: false, reason: `${id}.${field} must be a plain number.` };
        if (s.minimum !== undefined && typed < s.minimum) return { ok: false, reason: `${id}.${field} must be at least ${s.minimum}.` };
        if (s.maximum !== undefined && typed > s.maximum) return { ok: false, reason: `${id}.${field} must be at most ${s.maximum}.` };
      } else if (s.type === "boolean") {
        if (!/^(true|false)$/.test(typed)) return { ok: false, reason: `${id}.${field} must be true or false.` };
        typed = typed === "true";
      } else if (s.type !== "string") {
        return { ok: false, reason: `${id}.${field} takes a ${s.type}, which this page can't send.` };
      }
      if (s.enum && !s.enum.includes(typed)) return { ok: false, reason: `${id}.${field} must be one of: ${s.enum.join(", ")}.` };
      if (s.maxLength && typeof typed === "string" && typed.length > s.maxLength) typed = typed.slice(0, s.maxLength);
      args[field] = typed;
      const label = helper.fields?.[field];
      sending.push({
        field,
        hi: label?.hi || field,
        en: label?.en || String(s.description || field).slice(0, 90),
        shown: label?.values?.[typed] || (typeof typed === "number" ? typed.toLocaleString("en-IN") : String(typed)),
        code: label?.values?.[typed] ? String(typed) : "",
        // "said": the person's own words. "read": the AI's reading, so the card asks them to check it.
        from: Helpers.spoken(typed, words) ? "said" : "read",
      });
    }
    for (const field of helper.schema?.required || []) {
      if (args[field] === undefined) return { ok: false, reason: `${id} needs "${field}". Ask the person with website_show_question if you don't know it.` };
    }
    return { ok: true, helper, args, sending };
  }

  static spoken(typed, words) {
    if (typeof typed === "number") return Words.numbers(words).includes(String(typed)) || Amounts.find(words).includes(typed);
    return typeof typed === "string" && typed.length > 5 && words.includes(typed);
  }

  /**
   * Contact one site and run one of its shared read functions. The person has agreed. When
   * the site cannot be reached, it tries once more. A refusal is an answer, so it is final.
   *
   * :return: {ok, result, ms} or {ok: false, reason}. It never throws.
   */
  async ask(helper, args) {
    const first = await this.askOnce(helper, args, Helpers.CONNECT_MS, Helpers.ANSWER_MS);
    if (!first.unreached) return first;
    // Both tries together must end before the action's own limit of 60 seconds.
    return this.askOnce(helper, args, Helpers.CONNECT_MS, Helpers.ANSWER_MS / 2);
  }

  async askOnce(helper, args, connectMs, answerMs) {
    const started = Date.now();
    const client = new this.Client(new URL("bridge/action-bridge.html", helper.base).href, helper.site);
    try {
      await Helpers.within(client.connect(), connectMs);
      const live = (await Helpers.within(client.request("catalog"), connectMs / 2)).find((f) => f.name === helper.function);
      if (!live) return { ok: false, reason: "This site no longer offers that function." };
      if (live.effect !== "read") return { ok: false, reason: "This function changes something on that site, so it was not run." };
      const result = await Helpers.within(client.request("execute", { name: helper.function, args, requestId: crypto.randomUUID(), slyData: {} }), answerMs);
      if (JSON.stringify(result).length > Helpers.MAX_REPLY_CHARS) return { ok: false, reason: "The answer was too long to read safely." };
      if (result?.ok === false) return { ok: false, reason: `The site refused: ${String(result.reason || "no reason given").slice(0, 200)}` };
      return { ok: true, result, ms: Date.now() - started };
    } catch (error) {
      return { ok: false, unreached: true, reason: `The site did not answer (${String(error.message || error).slice(0, 120)}).` };
    } finally {
      client.dispose();
    }
  }

  static within(promise, ms) {
    let timer;
    return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`no answer in ${ms / 1000} s`)), ms); })]).finally(() => clearTimeout(timer));
  }

  /**
   * Meet a site this page was not built for: read its public list of functions and add its
   * reads as helpers. The person typed the address and pressed the button.
   *
   * :return: {ok, site, added} or {ok: false, reason}.
   */
  async addSite(address) {
    let base;
    try { base = new URL(".", address).href; } catch { return { ok: false, reason: "That is not a web address." }; }
    if (!base.startsWith("https://")) return { ok: false, reason: "The address must start with https://." };
    try {
      const response = await Helpers.within(fetch(`${base}agent-manifest.json`, { credentials: "omit" }), Helpers.CONNECT_MS);
      if (!response.ok) return { ok: false, reason: "This site publishes no agent file." };
      const manifest = await response.json();
      const site = String(manifest.brand || new URL(base).host).slice(0, 60);
      const client = new this.Client(new URL("bridge/action-bridge.html", base).href, site);
      let functions;
      try {
        await Helpers.within(client.connect(), Helpers.CONNECT_MS);
        functions = await client.request("catalog");
      } finally { client.dispose(); }
      const added = [];
      for (const f of functions.filter((x) => x.effect === "read").slice(0, 8)) {
        const id = `new_${f.name}`.slice(0, 60);
        this.byId.set(id, { id, topics: [], function: f.name, site, base, what: String(f.description || "").slice(0, 300), use: "A site the person added. Nobody here has checked it.", hi: "आपकी जोड़ी हुई साइट", fields: {}, links: [], schema: f.inputSchema, known: false });
        added.push(id);
      }
      return added.length ? { ok: true, site, added } : { ok: false, reason: "This site shares nothing with other sites." };
    } catch (error) {
      return { ok: false, reason: `Could not read that site (${String(error.message || error).slice(0, 100)}).` };
    }
  }

  /**
   * Read a site's own verdict. Code does this, never the AI. A site with no verdict we know
   * gives "info". "No signs found" gives "unproven", which is never shown as safe.
   */
  static verdict(helper, result) {
    const v = helper.verdict;
    if (!v) return { level: "info" };
    const hit = v.map?.[Helpers.at(result, v.path)];
    if (hit) return hit;
    if (v.careful_if && Helpers.at(result, v.careful_if) === true) return v.careful;
    return { level: "info" };
  }

  /**
   * List the official links a site gave with its answer.
   */
  static links(helper, result) {
    const out = [];
    for (const [url, name] of helper.links || []) {
      const href = Helpers.at(result, url);
      if (typeof href === "string" && href.startsWith("https://")) out.push({ href, name: String(Helpers.at(result, name) || new URL(href).host).slice(0, 90) });
    }
    return out;
  }

  static at(value, path) {
    return path.split(".").reduce((v, k) => (v === null || v === undefined ? undefined : v[k]), value);
  }
}
