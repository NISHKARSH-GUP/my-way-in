// Text checks that code can make for certain: masking private details, and comparing the
// numbers and quotes in an answer with the source they came from.

/**
 * Text helpers. Nothing here calls a model or the network.
 */
export class Words {
  /**
   * Hide details that no helper site needs, before the AI or any site sees the text.
   * Amounts stay. A web link stays, because a scam checker needs it.
   *
   * :param text: What the person said or pasted.
   * :return: The masked text and how many details were hidden.
   */
  static mask(text) {
    let hidden = 0;
    const hide = (label) => () => { hidden += 1; return label; };
    const masked = Words.asciiDigits(String(text))
      .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, hide("[email hidden]"))
      .replace(/[\w.-]{2,}@[a-z]{2,}\b/gi, hide("[UPI ID hidden]"))
      .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, hide("[PAN hidden]"))
      .replace(/\b[A-Z]\d{7}\b/g, hide("[passport number hidden]"))
      .replace(/(?<![\p{L}\p{M}])(OTP|PIN|CVV|MPIN|password|ओटीपी|पिन|पासवर्ड)([^\d\n]{0,12})\d{3,8}(?!\d)/giu, (all, word, gap) => { hidden += 1; return `${word}${gap}[code hidden]`; })
      .replace(/(?<![\d,.])\+?\(?\d(?:[\s().-]{0,2}\d){9,17}(?!\d|,\d)/g, (n) => (Words.isPrivateNumber(n) ? hide("[number hidden]")() : n));
    return { text: masked, hidden };
  }

  /** Tell a phone, account or ID number from two amounts, such as 80000-90000, or a date. */
  static isPrivateNumber(text) {
    const groups = text.match(/\d+/g);
    const amounts = groups.length > 1 && groups.every((g) => g.length >= 4 && /00$/.test(g));
    const date = /^\d{1,2}[-./]\d{1,2}[-./]\d{4}\b/.test(text);
    return !amounts && !date;
  }

  /**
   * Write the digits of Indian scripts, and wide digits, as 0-9, so numbers compare.
   */
  static asciiDigits(text) {
    return String(text)
      .replace(/[\u0966-\u0D6F]/g, (d) => { const n = (d.charCodeAt(0) - 0x966) % 0x80; return n < 10 ? String(n) : d; })
      .replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xFF10));
  }

  /**
   * List the numbers in a text, without thousands commas: "₹1,20,000.50" gives "120000.5".
   */
  static numbers(text) {
    const found = Words.asciiDigits(text).match(/\d[\d,]*(?:\.\d+)?/g) || [];
    return found.map((n) => String(Number(n.replace(/,/g, "")))).filter((n) => n !== "NaN");
  }

  /**
   * Give the numbers in a text that the source does not contain.
   */
  static strayNumbers(text, source) {
    const known = new Set(Words.numbers(source));
    return Words.numbers(text).filter((n) => !known.has(n));
  }

  /**
   * Tell whether some words appear in the source, whatever their case or spacing. Quote marks are ignored too.
   */
  static hasQuote(quote, source) {
    const flat = (s) => String(s).toLowerCase().replace(/[“”"'‘’`]/g, "").replace(/\s+/g, " ").trim();
    const wanted = flat(quote);
    return wanted.length >= 6 && flat(source).includes(wanted);
  }

  /**
   * Tell whether a sentence vouches for something. No checker can prove an offer is real.
   */
  static vouches(text) {
    const hindi = /(सुरक्षित|असली|सही|भरोसेमंद|सच्च[ाी]|genuine|real|safe|जेन्युइन|सेफ़?)\s+(है|हैं|लगत[ाी] है|लग रह[ाी] है)(?!\s*(या|कि))/;
    const english = /\b(is|are|looks?|seems?|appears?)\s+(?:\S+\s+)?(safe|genuine|real|legit(imate)?|trustworthy)\b/i;
    const denied = /(नहीं|सबूत|\bnot\b|\bnever\b|\bprove)/i;
    return (hindi.test(text) || english.test(text)) && !denied.test(text);
  }

  /**
   * Tell whether a line claims to know if this agent is registered. No site here looks that
   * up. They only say where the person can check.
   */
  static claimsRegistration(text) {
    const hindi = /(पंजीकृत|पंजीकरण|पंजीयन|रजिस्टर्ड|रजिस्ट्रेशन|लाइसेंस|सत्यापित)[^।,;]{0,25}(नहीं (है|हैं|दिखा|दिया|मिला)|के बिना)/;
    const english = /\b(agent|agency|he|she|they|company|recruiter)\b[^.,;]{0,20}\b((is|are|was|has|have)\b[^.,;]{0,12}(\bnot |\bno |\bun)|lacks? )(\w+ )?(registered|registration|licen[cs]ed?|verified)/i;
    const asks = /(या नहीं|\b(if|whether|unless)\b|अगर|यदि)/i;
    return text.split(/[।.;]/).some((part) => (hindi.test(part) || english.test(part)) && !asks.test(part));
  }

  /** Tell whether a line says the Rs 30,000 limit already includes GST. The law adds GST on top. */
  static includesGst(text) {
    return /30,?000[^।.;,]{0,25}(GST|जीएसटी)[^।.;,]{0,6}(सहित|समेत|शामिल|मिलाकर)/i.test(text)
      || /30,?000[^.;]{0,20}(includ\w*|inclusive of)[^.;]{0,6}GST/i.test(text)
      || /(GST|जीएसटी) (सहित|समेत|मिलाकर)[^।.;]{0,15}30,?000/i.test(text);
  }

  /**
   * Correct two habits of the AI's Hindi. It uses the formal word for employer, and it writes
   * that giving a fee is illegal. The law is against taking one.
   */
  static corrected(hi) {
    return hi.replaceAll("नियोक्ता", "मालिक")
      .replace(/((?:फ़ीस|फीस|फ़ीस|शुल्क) )देना(?= [\u0917\u095A]\u093C?\u0948\u0930)/g, "$1लेना");
  }

  /**
   * Tell whether a line tells the person to send money. The AI once repeated the agent's
   * "send the money today" as if it were this page's own advice.
   */
  static tellsToPay(text) {
    const english = /(^|[.;:!]\s*|,\s*(and |then |so )?|\b(please|just|you (should|must|need to|have to|can|may)) )(send|pay|transfer|deposit|hand over)\b(?! (nothing|no\b|attention))/i;
    const money = "(पैसा|पैसे|पैसों|रुपये|रुपए|रुपया|रकम|रक़म|रक़म|राशि|फ़ीस|फ़ीस|फीस|शुल्क|भुगतान)";
    const between = "(\\s+(आज|अभी|ही|तुरंत|तुरन्त|जल्दी|जल्द|से|को|उसे|उन्हें|उनको|एजेंट|UPI|कर|भेज|दे|जमा|ट्रांसफर|ट्रांसफ़र))*";
    const order = "\\s+(भेजें|भेजिए|भेजिये|भेजो|भेज दो|दें|दीजिए|दीजिये|दो|चुकाएँ|चुकाएं|चुकाइए|करें|कीजिए|करो)";
    const hindi = new RegExp(money + between + order + "(?=\\s*([।.,;!]|$|और(\\s|$)))");
    return english.test(text) || hindi.test(text);
  }

  /**
   * Tell whether a line explains how to pay. "Do not pay" and "before you pay, check" do
   * not. Asking for a receipt counts too, unless the line first says that they have paid.
   */
  static howToPay(text) {
    const denied = /(\b(not|never|don't|nothing)\b|नहीं|(^|\s)(मत|न)(\s|$))/i;
    const english = /\b(only pay|pay (them |the agent |the fee |it )?(only|by|through|via|using|with)|receipt\b.*\bbefore (you )?pay)/i;
    const hindi = /(पैसे|पैसा|भुगतान|फ़ीस|रक़म).*\sसे\s+(ही\s+)?(दीजिए|दें|दो|कीजिए|करें|चुकाइए|भेजिए)/;
    const receipt = /(\b(ask|get|take|demand|insist|collect|request)\b.*\breceipt|रसीद.*(माँग|मांग|मांग|लीजिए|लें|ले लो))/i;
    const paid = /(\balready\b|\byou('ve| have)? paid\b|पहले ही|(दे|कर) (दिए|दिया|दी|चुके))/i;
    const found = receipt.exec(text);
    // "If you have paid, ask for a receipt" is fine. "Ask for a receipt, and if you have paid, call" is not.
    if (found && !paid.test(text.slice(0, found.index + found[0].length)) && !/\b(not|never|don't)\b/i.test(text.slice(0, found.index))) return true;
    return (english.test(text) || hindi.test(text)) && !denied.test(text);
  }

  /**
   * Find English words left in a Hindi sentence. Names, web addresses and short forms such
   * as GST or OTP are fine: they start with a capital letter or contain a dot.
   */
  static englishIn(hindi) {
    return (String(hindi).match(/[A-Za-z][\w.@/:-]*/g) || []).filter((w) => /^[a-z]{3,}$/.test(w));
  }

  /**
   * Copy a JSON value without empty values and web addresses. The page shows a site's links
   * itself, so the AI does not need to read them.
   */
  static withoutLinks(value) {
    if (Array.isArray(value)) return value.map(Words.withoutLinks).filter((v) => v !== undefined);
    if (value && typeof value === "object") {
      const kept = Object.entries(value).map(([k, v]) => [k, Words.withoutLinks(v)]).filter(([, v]) => v !== undefined);
      return kept.length ? Object.fromEntries(kept) : undefined;
    }
    return value === null || value === "" || (typeof value === "string" && /^https?:\/\/\S+$/.test(value)) ? undefined : value;
  }

  /**
   * Collect every string and number in a JSON value, as one text to search.
   */
  static flatten(value, out = []) {
    if (value === null || value === undefined) return out;
    if (typeof value === "object") for (const v of Object.values(value)) Words.flatten(v, out);
    else out.push(String(value));
    return out;
  }
}
