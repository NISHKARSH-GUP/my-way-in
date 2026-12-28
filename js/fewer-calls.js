// Free AI plans allow about 100 calls a day. Some steps of a turn are always the same, so
// this page takes them itself and calls the AI only where something must be decided.
/**
 * Answers a model call on the page when the next step is already known.
 *
 * The AI still decides which sites to ask, what to send, what to ask the person, and how to
 * explain the answer. Permission and every check stay as they are.
 */
export class FewerCalls {
  /**
   * :param errand: The case, to see what is on the screen.
   * :param real: The fetch that reaches the model.
   */
  static wrap(errand, real) {
    return async (input, init) => {
      if (init?.method !== "POST" || !String(input).endsWith("/chat/completions")) return real(input, init);
      let step = null;
      try { step = FewerCalls.next(JSON.parse(init.body), errand); } catch { /* let the model decide */ }
      return step ? FewerCalls.reply(step) : real(input, init);
    };
  }

  /**
   * Find the next step when it needs no decision.
   *
   * :return: {tool, args}, {text}, or null when the model must decide.
   */
  static next({ messages, tools = [] }, errand) {
    const names = tools.map((t) => t.function.name);
    const start = messages.findLastIndex((m) => m.role === "user");
    const last = messages.slice(start + 1).findLast((m) => m.role === "tool");
    const ok = last && !/"ok":\s*false/.test(last.content) && /"ok":\s*true/.test(last.content);
    if (names.includes("website_read_results")) {
      if (!last) return errand.answered().length ? { tool: "website_read_results", args: {} } : null;
      return last.name === "website_show_answer" && ok ? { text: "shown" } : null;
    }
    if (!names.includes("website_ask_helpers") || !last) return null;
    if (errand.question) return { text: "सवाल स्क्रीन पर है।" };
    if (last.name === "website_ask_helpers" && ok && errand.settled() && errand.fallback()) return { text: "जवाब स्क्रीन पर है।" };
    if (last.name === "website_ask_helpers" && ok && errand.answered().length) return { tool: "reader", args: { request: "Explain to the person what the sites answered." } };
    if (last.name === "reader" && errand.answer) return { text: "जवाब स्क्रीन पर है।" };
    return null;
  }

  static reply({ tool, args, text }) {
    const delta = tool
      ? { role: "assistant", content: "", tool_calls: [{ index: 0, id: `page-${crypto.randomUUID()}`, type: "function", function: { name: tool, arguments: JSON.stringify(args) } }] }
      : { role: "assistant", content: text };
    const data = JSON.stringify({ id: "page", model: "none: this step needs no AI", choices: [{ index: 0, delta, finish_reason: tool ? "tool_calls" : "stop" }] });
    return new Response(`data: ${data}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "Content-Type": "text/event-stream" } });
  }
}
