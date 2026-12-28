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
      .replace(/(?<![\d,.])\+?\d(?:[\s-]?\d){9,17}(?!\d|,\d)/g, hide("[number hidden]"));
    return { text: masked, hidden };
  }

  /**
   * Write Devanagari digits as 0-9, so numbers compare whatever script they are in.
   */
  static asciiDigits(text) {
    return String(text).replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966));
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
    const hindi = /(सुरक्षित|असली|सही|भरोसेमंद|सच्च[ाी])\s+(है|हैं|लगत[ाी] है|लग रह[ाी] है)(?!\s*(या|कि))/;
    const english = /\b(is|are|looks?|seems?|appears?)\s+(safe|genuine|real|legit(imate)?|trustworthy)\b/i;
    const denied = /(नहीं|सबूत|\bnot\b|\bnever\b|\bprove)/i;
    return (hindi.test(text) || english.test(text)) && !denied.test(text);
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
