// Reads amounts of money written in Hindi words. The warning depends on the amount, so code
// reads it and checks the AI against it.
import { Words } from "./words.js";

/**
 * Finds amounts such as "अस्सी हज़ार", "डेढ़ लाख", "1 लाख 20 हज़ार" and "45 hazar".
 *
 * Speech recognition and hurried typing misspell these words, so they are compared without
 * the marks that people leave out.
 */
export class Amounts {
  /** 0 to 99. A slash separates other common spellings. */
  static UNITS = "शून्य एक दो तीन चार पांच छह/छः/छे/छ सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह/पन्द्रह सोलह सत्रह अठारह/अट्ठारह उन्नीस बीस इक्कीस बाईस/बाइस तेईस/तेइस चौबीस पच्चीस छब्बीस सत्ताईस/सत्ताइस अट्ठाईस/अठाइस/अट्ठाइस उनतीस/उन्तीस तीस इकतीस/इकत्तीस बत्तीस तैंतीस/तेतीस चौंतीस/चौतीस पैंतीस/पैतीस छत्तीस सैंतीस/सैतीस अड़तीस उनतालीस/उन्तालीस चालीस इकतालीस बयालीस/बयालिस तैंतालीस/तेतालीस चवालीस/चौवालीस पैंतालीस/पैतालीस छियालीस सैंतालीस/सैतालीस अड़तालीस उनचास/उन्चास पचास इक्यावन बावन तिरपन/तिरेपन चौवन/चौअन पचपन छप्पन सत्तावन अट्ठावन/अठावन उनसठ साठ इकसठ बासठ तिरसठ/तिरेसठ चौंसठ/चौसठ पैंसठ/पैसठ छियासठ सड़सठ/सरसठ अड़सठ/अरसठ उनहत्तर/उनत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर/पिचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी/उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी/पिचासी छियासी सत्तासी/सतासी अट्ठासी/अठासी नवासी नब्बे/नव्वे इक्यानवे/इक्यानबे बानवे/बानबे तिरानवे/तिरानबे चौरानवे/चौरानबे पचानवे/पंचानवे/पचानबे छियानवे/छियानबे सत्तानवे/सत्तानबे अट्ठानवे/अठानवे/अट्ठानबे निन्यानवे/निन्यानबे";
  static TIMES = { "सौ": 100, "सो": 100, "हज़ार": 1e3, "हजार": 1e3, "लाख": 1e5, "करोड़": 1e7, hazar: 1e3, hazaar: 1e3, hajar: 1e3, hajaar: 1e3, thousand: 1e3, lakh: 1e5, lac: 1e5, lakhs: 1e5, crore: 1e7, k: 1e3 };
  static WHOLE = { "डेढ़": 1.5, "डेड़": 1.5, "देड़": 1.5, "देढ़": 1.5, "देर": 1.5, "ढाई": 2.5, "ढ़ाई": 2.5, "धाई": 2.5, "अढ़ाई": 2.5 };
  static PART = { "साढ़े": 0.5, "साड़े": 0.5, "साडे": 0.5, "सवा": 0.25, "पौने": -0.25 };

  /** Write a word without nukta, doubled letters, or the length of i and u. */
  static plain(word) {
    return word.toLowerCase().normalize("NFD").replace(/\u093C/g, "").replace(/ँ/g, "ं").replace(/(.)्\1/g, "$1").replace(/ट्ठ/g, "ठ").replace(/च्छ/g, "छ").replace(/ी/g, "ि").replace(/ू/g, "ु").replace(/ई/g, "इ");
  }

  static table(entries) { return new Map(entries.map(([word, n]) => [Amounts.plain(word), n])); }

  static units = Amounts.table(Amounts.UNITS.split(" ").flatMap((names, n) => names.split("/").map((name) => [name, n])));
  static times = Amounts.table(Object.entries(Amounts.TIMES));
  static whole = Amounts.table(Object.entries(Amounts.WHOLE));
  static part = Amounts.table(Object.entries(Amounts.PART));

  /**
   * List the amounts said with a word such as सौ, हज़ार or लाख, in rupees.
   */
  static find(text) {
    const words = Words.asciiDigits(text).replace(/(\d)(?=[a-z\u0900-\u097F])/gi, "$1 ").match(/\d[\d,]*(?:\.\d+)?|[\p{L}\p{M}]+/gu) || [];
    const found = [];
    let total = 0; let last = Infinity; let number = null; let part = null;
    const close = () => { if (total) found.push(total); total = 0; last = Infinity; };
    for (const raw of words) {
      const word = Amounts.plain(raw);
      const times = Amounts.times.get(word);
      if (times && (number !== null || part !== null || total === 0)) {
        const value = (number ?? (part !== null ? 1 : null)) === null ? 1 : (number ?? 1) + (part ?? 0);
        // "पाँच सौ" after a larger part adds to it. Anything else starts a new amount.
        if (times >= last) close();
        total += value * times; last = times; number = null; part = null;
        continue;
      }
      const value = /^\d/.test(raw) ? Number(raw.replace(/,/g, "")) : Amounts.units.get(word) ?? Amounts.whole.get(word);
      if (value !== undefined) { if (number !== null) close(); number = value; continue; }
      if (Amounts.part.has(word)) { part = Amounts.part.get(word); continue; }
      close(); number = null; part = null;
    }
    close();
    return [...new Set(found.map(Math.round))];
  }

  /**
   * List every amount the person said, in words or in plain digits. A bare number that is
   * only part of an amount, such as the 1 in "1 लाख", is not counted.
   */
  static said(text) {
    const inWords = Amounts.find(text);
    const plain = Words.numbers(text).map(Number).filter((n) => n >= (inWords.length ? 1000 : 1));
    return [...new Set([...inWords, ...plain])];
  }

  /** Tell whether an amount is one the person said, or a sum of some of them. */
  static explains(amount, said) {
    let sums = new Set([0]);
    for (const n of said.slice(0, 8)) sums = new Set([...sums, ...[...sums].map((s) => s + n)]);
    return amount > 0 && sums.has(amount);
  }
}
