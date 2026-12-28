// Hindi or English speech in, and Hindi speech out, with what the browser already has.
/**
 * Listens in one language at a time, as browsers do, and reads Hindi aloud. Some browsers send the sound to their maker's
 * servers to turn it into text, so the page says so before the first use.
 */
export class Voice {
  static canListen() { return Boolean(globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition); }

  static hindiVoice() { return (globalThis.speechSynthesis?.getVoices() || []).find((v) => v.lang.replace("_", "-").startsWith("hi")); }

  /**
   * Start listening.
   *
   * :param lang: "hi-IN" or "en-IN".
   * :return: A function that stops.
   */
  static listen({ lang, onText, onEnd }) {
    const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
    const r = new Recognition();
    r.lang = lang; r.interimResults = true; r.continuous = true;
    let problem = null;
    r.onresult = (e) => onText(Array.from(e.results, (x) => x[0].transcript).join(" ").trim());
    r.onerror = (e) => { problem = e.error; };
    r.onend = () => onEnd(problem);
    r.start();
    return () => r.stop();
  }

  static say(text) {
    const synth = globalThis.speechSynthesis;
    if (!synth) return false;
    synth.cancel();
    // Some engines stop at about 200 letters, so speak one sentence at a time.
    for (const part of text.match(/[^।.!?\n]+[।.!?\n]*/g) || []) {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = "hi-IN"; u.rate = 0.9;
      const voice = Voice.hindiVoice();
      if (voice) u.voice = voice;
      synth.speak(u);
    }
    return true;
  }

  static quiet() { globalThis.speechSynthesis?.cancel(); }
}
