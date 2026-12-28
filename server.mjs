// Serves the page, turns recorded speech into text, and keeps the developer's AI key on the server.
//
// Start it with: npm start. The key comes from GROQ_API_KEY: in the .env file on your own
// computer, or in the host's environment settings. The browser never receives it.
import http from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

/**
 * The website's files, one route that passes the agents' model calls to Groq, and one that
 * passes a short recording to Groq's speech model. Nothing is saved.
 */
export class Server {
  static PROVIDER = "https://api.groq.com/openai/v1/chat/completions";
  static ROUTE = "/api/ai";
  /** Tried in this order. On Groq's free plan each allows 100 calls and 200,000 tokens a day. */
  static MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"];
  static SPEECH_PROVIDER = "https://api.groq.com/openai/v1/audio/transcriptions";
  static SPEECH_ROUTE = "/api/speech";
  /** Each allows 100 recordings a day on the free plan, apart from the models above. */
  static SPEECH_MODELS = ["whisper-large-v3", "whisper-large-v3-turbo"];
  /** Words to expect. No amount here: with one, the speech model wrote other amounts wrongly. */
  static SPEECH_WORDS = { hi: "विदेश में गोदाम की नौकरी, एजेंट, फ़ीस, रुपये, वीज़ा, लाख, हज़ार।", en: "job abroad, agent, fee, rupees, visa, lakh, UPI, OTP" };
  static MAX_SPEECH = 2_500_000;
  static MAX_BODY = 80_000;
  static MAX_ANSWER_TOKENS = 3000;
  static WINDOW_MS = 10 * 60_000;
  /** Only these can be fetched. Everything else, such as .env, does not exist to a visitor. */
  static FILES = new Set(["index.html", "styles.css", "site.js", "site-actions.js", "agent-manifest.json", "agent-mcp.json", "links.json", "my_way_in.network.json"]);
  static FOLDERS = new Set(["js", "data", "fonts", "bridge", "runtime", ".well-known"]);
  static TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8" };
  static WORKER_CSP = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
  static TODAY = "Today's free AI allowance for this site is used up. The example still works, or add your own key in AI settings.";
  static USED_UP = "The free AI allowance is used up for now. Try again in a few minutes, or add your own key in AI settings.";

  /**
   * :param env: The settings: GROQ_API_KEY, and optionally AI_MODELS, AI_CALLS_PER_VISITOR and AI_CALLS_PER_DAY.
   * :param fetcher: The fetch to use, replaced in tests.
   */
  constructor(env = process.env, fetcher = fetch) {
    this.key = (env.GROQ_API_KEY || "").trim();
    this.models = env.AI_MODELS ? env.AI_MODELS.split(",").map((m) => m.trim()).filter(Boolean) : Server.MODELS;
    this.perVisitor = Number(env.AI_CALLS_PER_VISITOR) || 30;
    this.perDay = Number(env.AI_CALLS_PER_DAY) || 290;
    this.busyUntil = new Map();
    this.onHost = Boolean(env.RENDER);
    this.fetch = fetcher;
    this.visitors = new Map();
    this.day = { date: "", calls: 0 };
    this.speech = { visitors: new Map(), day: { date: "", calls: 0 }, perVisitor: 15, perDay: 190 };
  }

  async instructions() {
    const network = JSON.parse(await readFile(path.join(ROOT, "my_way_in.network.json"), "utf8"));
    // The first line of each agent's instructions tells our agents' calls from anyone else's.
    this.openings = network.tools.filter((t) => t.instructions).map((t) => t.instructions.trim().split("\n")[0]);
  }

  async handle(req, res) {
    try {
      const { pathname } = new URL(req.url, "http://localhost");
      if (pathname === `${Server.ROUTE}/chat/completions`) return await this.model(req, res);
      if (pathname === Server.SPEECH_ROUTE) return await this.listen(req, res);
      if (req.method !== "GET" && req.method !== "HEAD") return Server.text(res, 405, "Method not allowed");
      return await this.file(req, res, decodeURIComponent(pathname));
    } catch (error) {
      if (!res.headersSent) Server.text(res, error instanceof URIError ? 400 : 500, "Something went wrong.");
      else res.end();
      return undefined;
    }
  }

  static text(res, status, message, headers = {}) {
    res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...headers });
    res.end(message);
  }

  async file(req, res, pathname) {
    const parts = (pathname === "/" ? "/index.html" : pathname).split("/").slice(1);
    const allowed = parts.length === 1 ? Server.FILES.has(parts[0]) : Server.FOLDERS.has(parts[0]);
    if (!allowed || parts.some((p) => !p || p === ".." || /[\\\0]/.test(p) || (p.startsWith(".") && p !== ".well-known"))) return Server.text(res, 404, "Not found");
    let body;
    try { body = await readFile(path.join(ROOT, ...parts)); } catch { return Server.text(res, 404, "Not found"); }
    const name = parts.join("/");
    if (name === "agent-manifest.json") body = this.manifest(body, req);
    const open = parts.length === 1 && name.endsWith(".json") || parts[0] === ".well-known";
    res.writeHead(200, {
      "Content-Type": Server.TYPES[path.extname(name)] || "application/octet-stream",
      "Cache-Control": name.endsWith(".woff2") ? "public, max-age=604800" : "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      ...(open ? { "Access-Control-Allow-Origin": "*" } : {}),
      ...(name === "runtime/sandbox-worker.js" ? { "Content-Security-Policy": Server.WORKER_CSP } : {}),
    });
    return res.end(req.method === "HEAD" ? undefined : body);
  }

  origin(req) {
    const host = req.headers.host || "";
    if (!/^[\w.-]+(:\d+)?$/.test(host)) return "";
    return `${this.onHost ? "https" : "http"}://${host}`;
  }

  /** With a key on the server, tell the page that the site pays and where to send model calls. */
  manifest(body, req) {
    const origin = this.origin(req);
    if (!this.key || !origin) return body;
    const manifest = JSON.parse(body);
    manifest.llm_router = { ...manifest.llm_router, base_url: `${origin}${Server.ROUTE}`, publisher_funded: true, mock: false };
    return JSON.stringify(manifest, null, 2);
  }

  /** Count one call. Returns false when this visitor, or everyone together, has had enough. */
  allow(req, count = this) {
    const now = Date.now();
    const date = new Date(now).toISOString().slice(0, 10);
    if (count.day.date !== date) count.day = { date, calls: 0 };
    const ip = (this.onHost && (req.headers["cf-connecting-ip"] || String(req.headers["x-forwarded-for"] || "").split(",")[0].trim())) || req.socket.remoteAddress;
    if (count.visitors.size > 5000) for (const [k, v] of count.visitors) if (now - v.since > Server.WINDOW_MS) count.visitors.delete(k);
    let v = count.visitors.get(ip);
    if (!v || now - v.since > Server.WINDOW_MS) count.visitors.set(ip, v = { since: now, calls: 0 });
    if (v.calls >= count.perVisitor || count.day.calls >= count.perDay) return false;
    v.calls += 1; count.day.calls += 1;
    return true;
  }

  static async bytes(req, most) {
    const chunks = []; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > most) return null; chunks.push(chunk); }
    return Buffer.concat(chunks);
  }

  static async body(req) {
    const bytes = await Server.bytes(req, Server.MAX_BODY);
    try { return JSON.parse(bytes.toString("utf8")); } catch { return null; }
  }

  /** Turn one short recording into text. The answer is {text}, empty when nobody spoke. */
  async listen(req, res) {
    if (req.method !== "POST") return Server.text(res, 405, "Method not allowed");
    if (!this.key) return Server.text(res, 503, "This site cannot turn speech into text.");
    if (req.headers.origin !== this.origin(req)) return Server.text(res, 403, "Only this site's own page can use its AI key.");
    const kind = /^audio\/(webm|mp4|ogg|wav)\b/.exec(req.headers["content-type"] || "")?.[1];
    const language = new URL(req.url, "http://localhost").searchParams.get("language");
    if (!kind || !["hi", "en"].includes(language)) return Server.text(res, 400, "Send a recording in Hindi or English.");
    const sound = await Server.bytes(req, Server.MAX_SPEECH);
    if (!sound?.length) return Server.text(res, 413, "The recording is empty or too long.");
    if (!this.allow(req, this.speech)) return Server.text(res, 429, Server.USED_UP);
    let busy = false;
    for (const model of Server.SPEECH_MODELS) {
      const form = new FormData();
      for (const [name, value] of Object.entries({ model, language, prompt: Server.SPEECH_WORDS[language], temperature: "0", response_format: "verbose_json" })) form.append(name, value);
      form.append("file", new Blob([sound]), `speech.${kind}`);
      const reply = await this.fetch(Server.SPEECH_PROVIDER, { method: "POST", headers: { Authorization: `Bearer ${this.key}` }, body: form, signal: AbortSignal.timeout(25_000) });
      if (reply.ok) {
        const heard = await reply.json();
        // For silence the model invents words such as "Thank you", and says it doubts them.
        const text = (heard.segments || []).filter((s) => s.no_speech_prob < 0.6).map((s) => s.text).join("").trim();
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        return res.end(JSON.stringify({ text }));
      }
      console.error(`Speech refused: ${model} ${reply.status}`);
      busy ||= reply.status === 429;
    }
    return Server.text(res, busy ? 429 : 502, busy ? Server.USED_UP : "The speech service could not answer.");
  }

  /** Tell whether a streamed reply holds a tool call or some text, and no error. */
  static usable(stream) {
    let found = false;
    for (const line of stream.split("\n")) {
      if (!line.startsWith("data: {")) continue;
      let data; try { data = JSON.parse(line.slice(6)); } catch { return false; }
      if (data.error) return false;
      const delta = data.choices?.[0]?.delta;
      if (delta?.tool_calls?.length || delta?.content?.trim()) found = true;
    }
    return found;
  }

  async model(req, res) {
    if (req.method !== "POST") return Server.text(res, 405, "Method not allowed");
    if (!this.key) return Server.text(res, 503, "This site has no AI key of its own. Add yours in AI settings.");
    if (req.headers.origin !== this.origin(req)) return Server.text(res, 403, "Only this site's own page can use its AI key.");
    const asked = await Server.body(req);
    const first = asked?.messages?.[0];
    if (!Array.isArray(asked?.messages) || first?.role !== "system" || !this.openings.some((o) => String(first.content).includes(o))) return Server.text(res, 400, "Only this site's own agents can use its AI key.");
    if (!this.allow(req)) return Server.text(res, 429, this.day.calls >= this.perDay ? Server.TODAY : Server.USED_UP);

    const stop = new AbortController();
    res.on("close", () => stop.abort());
    let wait = Infinity;
    // Each model has its own allowance, so when one is busy the next may still be free.
    for (const model of this.models) {
      const left = ((this.busyUntil.get(model) || 0) - Date.now()) / 1000;
      if (left > 0) { wait = Math.min(wait, left); continue; }
      const reply = await this.fetch(Server.PROVIDER, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.key}` },
        body: JSON.stringify({ model, messages: asked.messages, ...(asked.tools?.length ? { tools: asked.tools, tool_choice: "auto" } : {}), stream: true, max_completion_tokens: Server.MAX_ANSWER_TOKENS, temperature: 0.2 }),
        signal: stop.signal,
      });
      const problem = await reply.text();
      if (reply.ok) {
        // A model can fail after it said 200: an error inside the stream, or no words at all.
        if (Server.usable(problem)) {
          res.writeHead(200, { "Content-Type": reply.headers.get("content-type") || "text/event-stream", "Cache-Control": "no-store" });
          return res.end(problem);
        }
        console.error(`AI call gave nothing usable: ${model} ${problem.match(/"code":\s*"(\w+)"/)?.[1] || "empty"}`);
        continue;
      }
      // The log says what went wrong, never what the person wrote.
      let code = ""; try { code = JSON.parse(problem).error?.code || ""; } catch { /* not JSON */ }
      console.error(`AI call refused: ${model} ${reply.status} ${code}`);
      if (reply.status === 429) {
        const seconds = Number(reply.headers.get("retry-after")) || 20;
        this.busyUntil.set(model, Date.now() + seconds * 1000);
        wait = Math.min(wait, seconds);
      }
    }
    if (wait === Infinity) return Server.text(res, 502, "The AI provider could not answer. Try again, or add your own key in AI settings.");
    return Server.text(res, 429, wait > 300 ? Server.TODAY : Server.USED_UP, { "Retry-After": String(Math.ceil(wait)) });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const secrets = path.join(ROOT, ".env");
  if (existsSync(secrets)) process.loadEnvFile(secrets);
  const site = new Server();
  await site.instructions();
  const port = Number(process.env.PORT) || 8137;
  const host = process.env.RENDER ? "0.0.0.0" : "127.0.0.1";
  http.createServer((req, res) => site.handle(req, res)).listen(port, host, () => {
    console.log(`Open http://localhost:${port}/`);
    console.log(site.key ? "The site pays for AI calls with the key in GROQ_API_KEY." : "No GROQ_API_KEY found, so visitors must add their own key.");
  });
}
