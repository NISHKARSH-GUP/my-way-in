// Hindi or English speech in, and Hindi speech out.
/**
 * Records what a person says and has this site's server turn it into text. Some browsers,
 * such as Brave, block the speech recognition built into others, so that is only the
 * fallback for a server without an AI key. Reads Hindi aloud with the browser's own voice.
 */
export class Voice {
  static LONGEST_MS = 60_000;
  /** Below this the recording holds no speech. The speech model would invent some. */
  static QUIET = 0.012;
  static KINDS = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  /** Set by the page: true when the server has a key for speech. */
  static server = false;

  static canRecord() { return Voice.server && Boolean(globalThis.navigator?.mediaDevices?.getUserMedia && globalThis.MediaRecorder); }

  static canListen() { return Voice.canRecord() || Boolean(globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition); }

  static hindiVoice() { return (globalThis.speechSynthesis?.getVoices() || []).find((v) => v.lang.replace("_", "-").startsWith("hi")); }

  /**
   * Start listening. Exactly one onEnd follows.
   *
   * :param lang: "hi-IN" or "en-IN".
   * :param onText: Called with the words heard.
   * :param onWriting: Called when recording has stopped and the words are being written.
   * :param onEnd: Called with null, or with a problem: "blocked", "silent", "busy" or "failed".
   * :return: A function that stops.
   */
  static listen(options) { return Voice.canRecord() ? Voice.record(options) : Voice.recognise(options); }

  static record({ lang, onText, onWriting, onEnd }) {
    let recorder = null;
    let stopped = false;
    const stop = () => { stopped = true; if (recorder?.state === "recording") recorder.stop(); };
    (async () => {
      let sound;
      try { sound = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { return onEnd("blocked"); }
      const off = () => sound.getTracks().forEach((t) => t.stop());
      if (stopped) { off(); return onEnd(null); }
      const parts = [];
      try {
        recorder = new MediaRecorder(sound, { mimeType: Voice.KINDS.find((k) => MediaRecorder.isTypeSupported(k)), audioBitsPerSecond: 32_000 });
        const done = new Promise((resolve, reject) => { recorder.onstop = resolve; recorder.onerror = reject; });
        recorder.ondataavailable = (e) => parts.push(e.data);
        recorder.start();
        const loudness = Voice.loudness(sound);
        const limit = setTimeout(stop, Voice.LONGEST_MS);
        await done.finally(() => { clearTimeout(limit); off(); });
        if (loudness() < Voice.QUIET) return onEnd("silent");
        onWriting();
        const reply = await fetch(`/api/speech?language=${lang.slice(0, 2)}`, { method: "POST", headers: { "Content-Type": recorder.mimeType }, body: new Blob(parts) });
        if (!reply.ok) return onEnd(reply.status === 429 ? "busy" : "failed");
        const { text } = await reply.json();
        if (text) onText(text);
        return onEnd(text ? null : "silent");
      } catch { off(); return onEnd("failed"); }
    })();
    return stop;
  }

  /** Follow how loud the sound gets. Returns a function that ends this and gives the peak. */
  static loudness(sound) {
    let peak = 0; let heard = false;
    try {
      const context = new AudioContext();
      const meter = context.createAnalyser();
      const wave = new Float32Array(meter.fftSize);
      context.createMediaStreamSource(sound).connect(meter);
      const timer = setInterval(() => { if (context.state !== "running") return; heard = true; meter.getFloatTimeDomainData(wave); for (const x of wave) peak = Math.max(peak, Math.abs(x)); }, 40);
      return () => { clearInterval(timer); context.close(); return heard ? peak : 1; };
    } catch { return () => 1; } // Without a meter, let the server decide.
  }

  static recognise({ lang, onText, onEnd }) {
    const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
    const r = new Recognition();
    r.lang = lang; r.interimResults = true; r.continuous = true;
    let problem = null;
    r.onresult = (e) => onText(Array.from(e.results, (x) => x[0].transcript).join(" ").trim());
    r.onerror = (e) => { problem = { "no-speech": "silent", "not-allowed": "blocked" }[e.error] || "failed"; };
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
