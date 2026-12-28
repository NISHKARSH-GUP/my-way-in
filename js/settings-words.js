// The challenge's runtime draws the AI settings in English only, and its files stay
// unchanged. This turns what it draws into Hindi when the page is in Hindi.
/**
 * Swaps the panel's text between English and Hindi. It also corrects three lines that are
 * not true on this page, in both languages.
 */
export class SettingsWords {
  static CONNECT_HELP = "किसी AI कंपनी से जोड़िए, या नीचे किसी कंपनी को चुनकर key बनाइए, उसे “API key” में डालिए और “सहेजकर शुरू कीजिए” दबाइए। आपकी key सिर्फ़ इस टैब में रहती है।";
  /** Each line: the runtime's English, our Hindi and, where the English is wrong here, our English. */
  static LINES = [
    ["⚙ AI model settings", "⚙ AI मॉडल की सेटिंग"],
    [/^In use: .* paid for by this site, no key needed$/, "अभी चल रहा है: Groq के खुले AI मॉडल। ख़र्च यह साइट देती है, आपको key नहीं चाहिए।", "In use: open AI models on Groq. This site pays, so you need no key."],
    ["In use: no key yet", "अभी कोई key नहीं लगी है"],
    [/^In use: (.*) · key ending (.*)$/, "अभी चल रहा है: $1। key के आख़िरी अक्षर $2"],
    [/^In use: (.*) · key set$/, "अभी चल रहा है: $1। key लगी है"],
    ["Don't have an API key?", "API key नहीं है?"],
    ["An API key is a private code from an AI provider. It lets this page use that provider for you; it is not your password.", "API key किसी AI कंपनी का दिया निजी कोड है। इससे यह पेज आपके लिए उस कंपनी का AI चलाता है। यह आपका पासवर्ड नहीं है।"],
    ["What is an API key and how do I get one?", "API key क्या है और कैसे मिलती है?"],
    ["Choose a provider below and create a key. Its recommended settings will be filled in for you.", "नीचे से एक कंपनी चुनिए और key बनाइए। उसकी सही सेटिंग अपने आप भर जाएगी।"],
    ["Free tier", "मुफ़्त भी है"],
    ["Billing may be required", "पैसे लग सकते हैं"],
    ["Free tiers have usage limits and may vary by region. Other providers may require billing.", "मुफ़्त इस्तेमाल की एक हद होती है, जो देश के हिसाब से बदल सकती है। बाक़ी कंपनियाँ पैसे ले सकती हैं।"],
    ["API key", "API key"],
    ["Paste your API key", "अपनी API key यहाँ डालिए"],
    [/^Manage this key on (OpenRouter|Otari)$/, "$1 पर यह key देखिए"],
    ["See what it spends, set a spending limit, or revoke it.", "देखिए कितना ख़र्च हुआ, ख़र्च की हद लगाइए या key बंद कीजिए।"],
    ["See what it spends, or revoke it.", "देखिए कितना ख़र्च हुआ, या key बंद कीजिए।"],
    ["Save and start", "सहेजकर शुरू कीजिए"],
    ["or", "या"],
    [/^Connect with Otari \((US|EU)\)$/, "Otari से जोड़िए ($1)"],
    ["Connect with OpenRouter", "OpenRouter से जोड़िए"],
    [/^Connect with Otari: pick the region/, "Otari से जोड़ना: आपका Otari खाता जहाँ का है, वह चुनिए (US या EU)। otari.ai पर साइन इन करके इस साइट के लिए key को मंज़ूरी दीजिए। कुछ कॉपी नहीं करना। ख़र्च की हद और key कब तक चले, यह आप तय करते हैं।"],
    [/^Connect with OpenRouter: sign in/, "OpenRouter से जोड़ना: साइन इन करके इस साइट के लिए key को मंज़ूरी दीजिए। कुछ कॉपी नहीं करना। इसमें मुफ़्त मॉडल चलता है, जिसकी रोज़ की एक हद है।"],
    ["Advanced settings (optional)", "और सेटिंग (ज़रूरी नहीं)"],
    ["Model (optional)", "मॉडल (ज़रूरी नहीं)"],
    ["Model", "मॉडल"],
    ["Uses this site's model", "ख़ाली छोड़ें तो साइट का मॉडल चलेगा"],
    ["Provider URL (optional)", "AI कंपनी का पता (ज़रूरी नहीं)"],
    ["Uses the configured default", "ख़ाली छोड़ें तो तय पता चलेगा"],
    ["Your browser sends your key directly to the Provider URL above.", "आपका ब्राउज़र आपकी key सीधे ऊपर लिखे पते पर भेजता है।"],
    [/^Your browser sends your key directly to (\S+), this site's router/, "आपका ब्राउज़र आपकी key सीधे $1 पर भेजता है।"],
    [/^Saved setups are kept in this browser/, "आपकी key सिर्फ़ इस टैब में रहती है और टैब बंद करने पर मिट जाती है।", "Your key stays in this tab and is deleted when you close it."],
    ["API key is required. Paste your key above to continue.", "API key चाहिए। ऊपर अपनी key डालिए।"],
    [/^(.+) key detected\. Recommended settings are ready\.$/, "यह $1 की key है। सही सेटिंग भर दी गई है।"],
    [/^(.+) selected\. Create a key in the new tab, then paste it here\.$/, "$1 चुना गया। नए टैब में key बनाइए, फिर यहाँ डालिए।"],
    [/^The page can't tell which provider this key is for\./, "पता नहीं चला कि यह key किस कंपनी की है। AI कंपनी का पता देख लीजिए, फिर “सहेजकर शुरू कीजिए” दबाइए।"],
    [/^Model "(.+)" is not published by this upstream\. Available: (.+)\.$/, "इस कंपनी के पास “$1” मॉडल नहीं है। ये मिल सकते हैं: $2।"],
    [/^Saved setup .*Reloading\.\.\.$/, "key लग गई। पेज फिर से खुल रहा है…", "Your key is set. Reloading…"],
    [/^To start, (connect|add) an AI provider/, "SETUP", "Connect an AI provider, or choose one, create a key on its site, paste it into the API key field and select Save and start. Your key stays in this tab only."],
    [/^Opening (OpenRouter|Otari)\.\.\.$/, "$1 खुल रहा है…"],
    [/^Connected to (OpenRouter|Otari)\./, "$1 से जुड़ गए। key सिर्फ़ इस टैब में रहती है।", "Connected to $1. Your key stays in this tab only."],
    [/^The (OpenRouter|Otari) sign-in (was|failed)/, "$1 से जुड़ना पूरा नहीं हुआ। फिर से कोशिश कीजिए।"],
    [/^Could not start the (OpenRouter|Otari) sign-in/, "$1 से जुड़ना शुरू नहीं हो सका। फिर से कोशिश कीजिए।"],
    [/^Connect with (OpenRouter|Otari) needs this page/, "$1 से जोड़ने के लिए इस पेज को अलग टैब में https पते पर खोलिए।"],
    ["Agents working for you", "आपके लिए काम कर रहे एजेंट"],
    ["My Way In", "मेरा रास्ता"],
    ["🧭 My Way In", "🧭 मेरा रास्ता"],
    ["your concierge", "आपका मददगार"],
    [/^your concierge · (.+)$/, "आपका मददगार · $1"],
    ["Ready when you are.", "हम तैयार हैं।"],
    ["Working…", "काम चल रहा है…"],
    [/^Running .*…$/, "काम चल रहा है…"],
    [/^Done — see your answer/, "हो गया। जवाब ऊपर देखिए।", "Done. Your answer is above."],
    ["Instructions", "एजेंट को दिए गए निर्देश (अंग्रेज़ी में)"],
    ["What it did this session", "इस बार क्या-क्या किया"],
    ["Nothing yet.", "अभी कुछ नहीं।"],
    ["Loaded when first contacted.", "पहली बार बात होने पर दिखेगा।"],
  ].map(([from, hi, en]) => [from, hi === "SETUP" ? SettingsWords.CONNECT_HELP : hi, en]);

  static hindi = true;
  static root = null;
  static seen = new WeakMap();

  /**
   * Give the text to show for one text of the runtime's.
   *
   * :param source: The runtime's own text.
   * :param hindi: True for Hindi, false for English.
   * :return: The text to show. A text not on the list stays as it is.
   */
  static say(source, hindi) {
    const text = source.replace(/\s+/g, " ").trim();
    for (const [from, hi, en] of SettingsWords.LINES) {
      const hit = typeof from === "string" ? from === text : from.exec(text);
      if (!hit) continue;
      const to = hindi ? hi : en;
      if (!to) return source;
      const filled = typeof from === "string" ? to : to.replace(/\$(\d)/g, (_, n) => hit[n]);
      return source.match(/^\s*/)[0] + filled + source.match(/\s*$/)[0];
    }
    return source;
  }

  /** Start on the panel, once the runtime has drawn it. */
  static start(root) {
    SettingsWords.root = root;
    SettingsWords.watcher = new MutationObserver(() => SettingsWords.apply());
    SettingsWords.apply();
  }

  static show(hindi) {
    SettingsWords.hindi = hindi;
    SettingsWords.apply();
  }

  static apply() {
    const { root, watcher, hindi } = SettingsWords;
    if (!root) return;
    watcher.disconnect(); // Our own changes must not wake the watcher.
    root.lang = hindi ? "hi" : "en";
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const node = texts.currentNode;
      if (node.data.trim() && !node.parentElement.closest("pre, script, style")) SettingsWords.swap(node, node.data, (t) => { node.data = t; });
    }
    for (const box of root.querySelectorAll("input[placeholder]")) SettingsWords.swap(box, box.placeholder, (t) => { box.placeholder = t; });
    watcher.observe(root, { childList: true, characterData: true, subtree: true });
  }

  /** Remember the runtime's text for a place, so that it can change back. */
  static swap(place, now, write) {
    const before = SettingsWords.seen.get(place);
    const source = before?.shown === now ? before.source : now;
    const shown = SettingsWords.say(source, SettingsWords.hindi);
    SettingsWords.seen.set(place, { source, shown });
    if (shown !== now) write(shown);
  }
}
