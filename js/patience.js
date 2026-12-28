// Free AI plans allow only so many words a minute. When a provider says "try again in
// 12 seconds", this waits and asks again, so the person still gets the whole answer.
/**
 * Adds waiting to the page's calls to an AI model. Every other request is left alone.
 */
export class Patience {
  static TRIES = 3;
  static LONGEST_S = 35;

  /**
   * :param onWait: Called with the seconds left to wait, and with 0 when the wait is over.
   * :param real: The fetch to use.
   * :return: A fetch that waits when a model call is refused for speed.
   */
  static wrap(onWait, real = globalThis.fetch.bind(globalThis)) {
    return async (input, init) => {
      let reply = await real(input, init);
      if (init?.method !== "POST" || !String(input).endsWith("/chat/completions")) return reply;
      for (let i = 0; i < Patience.TRIES && reply.status === 429; i += 1) {
        const seconds = Patience.seconds(reply.headers.get("retry-after"), await reply.clone().text());
        if (!(seconds <= Patience.LONGEST_S)) break;
        onWait(seconds);
        try { await Patience.sleep(seconds * 1000 + 400, init.signal); } finally { onWait(0); }
        reply = await real(input, init);
      }
      return reply;
    };
  }

  /** The wait the provider asks for, or NaN when it gives none or asks for minutes. */
  static seconds(header, text) {
    if (/^\d+(\.\d+)?$/.test(header || "")) return Number(header);
    const m = text.match(/try again in ([\d.]+)(ms|s)\b/i);
    return m ? Number(m[1]) / (m[2].toLowerCase() === "ms" ? 1000 : 1) : NaN;
  }

  static sleep(ms, signal) {
    return new Promise((resolve, reject) => {
      const stop = () => { clearTimeout(timer); reject(signal.reason); };
      const timer = setTimeout(() => { signal?.removeEventListener("abort", stop); resolve(); }, ms);
      if (signal?.aborted) stop(); else signal?.addEventListener("abort", stop, { once: true });
    });
  }
}
