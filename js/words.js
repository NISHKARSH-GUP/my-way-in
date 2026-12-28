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
      .replace(/(?<![/=.-])\b[A-Z]{5}\d{4}[A-Z]\b/gi, hide("[PAN hidden]"))
      .replace(/(?<![/=.-])\b[A-Z]\d{7}\b/gi, hide("[passport number hidden]"))
      // "482913 is your OTP": the number comes first. An amount has a sign, a comma or a zero ending.
      .replace(/(?<![\d,.₹]|₹ |rs\.? ?)\d{4,8}(?!\d|,\d)(\s+(?:(?:is|as|hai|है|your|the|my|aapka|apka|mera|आपका|मेरा|login|verification|one[- ]time)\s+){0,4}(?:OTP|PIN|CVV|MPIN|password|code|ओटीपी|पिन|पासवर्ड|कोड)(?![\p{L}\p{M}]))/giu, (all, after) => (/^\d+000\b/.test(all) ? all : (hidden += 1, `[code hidden]${after}`)))
      // Shorter account numbers are hidden only straight after a word that says what they are.
      .replace(/((?:account|a\/c|acct?|खाता|खाते|अकाउंट|एकाउंट)(?:\s*(?:का\s*)?(?:number|no\.?|num|नंबर|नम्बर|संख्या))[\s:.#-]*(?:(?:is|hai|है)[\s:.-]*)?)(?:\d{3,6}(?:[ -]\d{3,6}){1,4}|\d{6,18})(?!\d|,\d)/giu, (all, before) => { hidden += 1; return `${before}[account number hidden]`; })
      .replace(/((?:account|a\/c|acct?|खाता|अकाउंट|एकाउंट)[\s:#-]{1,3})\d{8,18}(?!\d|,\d)/giu, (all, before) => { hidden += 1; return `${before}[account number hidden]`; })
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
    const word = "(पंजीकृत|पंजीकरण|पंजीयन|रजिस्टर्ड|रजिस्ट्रेशन|लाइसेंस|लाइसेंसी|सत्यापित)";
    const hindi = new RegExp(`${word}[^।,;]{0,30}(नहीं (है|हैं|था|थी|दिख|दिया|मिल|लग|पाय|पाई|हुआ|रख)|के बिना)|(अपंजीकृत|(ग़ैर|ग़ैर|गैर)[- ]?(पंजीकृत|लाइसेंसी)|बिना (लाइसेंस|पंजीकरण|रजिस्ट्रेशन)( के| वाला| का)?)( एजेंट)? (है|हैं|लगत|दिखत)|(सूची|लिस्ट)[^।,;]{0,20}नहीं (है|हैं|दिख|मिल)|${word} (है|हैं)(?! (या|कि))`);
    const english = /\b(agent|agency|he|she|they|company|recruiter)\b[^.,;]{0,20}\b((is|are|was|has|have)\b[^.,;]{0,12}(\bnot |\bno |\bun)|lacks? )(\w+ )?(registered|registration|licen[cs]ed?|verified)/i;
    const seems = /\b(((do|does|did|could|can|may|might)( not|n't)|cannot|never) (appear|seem|look|hold|have|show|be|come up)|(is|are|was)n't|(not|n't|never) (found|listed|on|in))\b[^.,;]{0,30}\b(registered|unregistered|registration|licen[cs]ed?|unlicen[cs]ed|verified|unverified|list|register|eMigrate)\b|\b(appears?|seems?|looks?) (to be |to have )?(not |no )?(\w+ )?(un)?(registered|licen[cs]ed?|verified|registration)\b/i;
    const vouched = /\b(agent|agency|he|she|they|company|recruiter) (is|are) (\w+ )?(registered|licen[cs]ed|verified)\b/i;
    const asks = /(या नहीं|\b(if|whether|unless)\b|अगर|यदि)/i;
    const claims = (part) => [hindi, english, seems, vouched].some((r) => r.test(part)) && !asks.test(part);
    return text.split(/[।.;]/).some((part) => claims(part) || part.split(",").some(claims));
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
    return english.test(text) || hindi.test(text) || Words.allowsPaying(text);
  }

  /** Tell whether a line permits paying, such as "you can pay the agent". */
  static allowsPaying(text) {
    const english = /\b(you|he|she|they) (can|could|may|might)( \w+)? (send|pay|transfer|deposit)\b(?! (nothing|no\b|attention))|\b(fine|ok|okay|safe|all right|alright|no (problem|harm)|nothing wrong)\b[^.;]{0,12}\b(to (pay|send|transfer)|(in |with )?(paying|sending))\b|\b(paying|sending)\b[^.,;]{0,25}\b(is|are) (fine|ok|okay|safe|all right|alright)\b|\bgo ahead\b[^.;]{0,10}\bpay/i;
    const money = "(पैसा|पैसे|रुपये|रुपए|रकम|राशि|फीस|शुल्क|भुगतान)";
    const hindi = new RegExp(`${money}(\\s+(आज|अभी|भी|ही|उसे|उन्हें|एजेंट|को|से|UPI))*\\s+((दे|भेज|चुका|कर|जमा कर|ट्रांसफर कर) (सकते|सकती)|(देना|भेजना|चुकाना|करना) (ठीक|सही|सुरक्षित|ज़रूरी|जरूरी)|(देने|भेजने|करने) में (कोई )?(दिक्कत|हर्ज|परेशानी|खतरा) नहीं)`);
    const plain = text.normalize("NFD").replace(/\u093C/g, "");
    return (english.test(text) && !/\b(not|never|n't) (\w+ )?(fine|ok|okay|safe|all right|alright)\b/i.test(text)) || (hindi.test(plain) && !/(ठीक|सही|सुरक्षित|जरूरी) नहीं/.test(plain));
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
