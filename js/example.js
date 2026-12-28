// An example that needs no AI key. The AI's part is written here beforehand. Everything
// else is real: the consent card, the live sites, and the checks on each quote and number.
import { Words } from "./words.js";

export class Example {
  static OFFER = "विदेश में गोदाम की नौकरी है। एजेंट कहता है आज ही 80,000 रुपये UPI से भेज दो, तभी वीज़ा पक्का होगा। इंटरव्यू नहीं होगा। सीटें कम हैं।";
  static COUNTRIES = { "दुबई": ["AE", "Dubai"], "सऊदी अरब": ["SA", "Saudi Arabia"], "क़तर": ["QA", "Qatar"], "मलेशिया": ["MY", "Malaysia"] };

  constructor(errand, askPermission) { this.case = errand; this.askPermission = askPermission; }

  async next() {
    const c = this.case;
    const pause = () => new Promise((r) => setTimeout(r, 700));
    await pause();
    const said = c.said.at(-1);
    const country = Example.COUNTRIES[said.text];
    if (!country) {
      c.showQuestion({ hi: "नौकरी किस देश में है?", en: "Which country is the job in?", choices: Object.entries(Example.COUNTRIES).map(([hi, [, en]]) => ({ hi, en })) });
      return;
    }
    const asks = [
      { helper: "fee_limit", values: [["from", "IN"], ["to", country[0]], ["job", "general"], ["asked", "80000"]].map(([field, value]) => ({ field, value })) },
      { helper: "offer_check", values: [{ field: "text", value: `Warehouse job in ${country[1]}. The agent says send Rs 80,000 by UPI today, only then the visa will be confirmed. There will be no interview. Few seats left.` }, { field: "language", value: "en" }] },
    ];
    if (!await this.askPermission(asks)) {
      c.showQuestion({ hi: "ठीक है, किसी से नहीं पूछा। फिर से देखना है?", en: "All right, nobody was asked. Look again?", choices: [{ hi: said.text, en: country[1] }] });
      return;
    }
    await c.askHelpers(asks);
    const points = [
      ["reason", "fee_limit", "No recruiting agent shall collect from the worker the service charges more than a maximum of thirty thousand rupees", "भारत के क़ानून में एजेंट 30,000 रुपये और GST से ज़्यादा नहीं ले सकता।", "Indian law lets an agent charge at most Rs 30,000 plus GST."],
      ["reason", "fee_limit", "Charging recruitment fees to prospective employees is illegal in the UAE.", "दुबई में काम देने के बदले मज़दूर से फ़ीस लेना ग़ैरक़ानूनी है।", "In the UAE it is illegal to charge a worker a recruitment fee."],
      ["reason", "offer_check", "A real employer pays you. It does not ask you to pay to join.", "नौकरी देने के लिए पैसे माँग रहे हैं। असल मालिक आपको पैसे देता है, आपसे लेता नहीं।", "They ask you to pay to get the job. A real employer pays you."],
      ["reason", "offer_check", "It rushes you: pay or join today, few seats left.", "जल्दी मचा रहे हैं, ताकि आप रुककर सोचें नहीं।", "They rush you so that you do not stop to check."],
      ["step", "offer_check", "Do not pay anything, not even a small amount.", "एक रुपया भी मत दीजिए। ज़ोर डालें तो बात बंद कर दीजिए।", "Do not pay anything. If they insist, stop replying."],
      ["step", "offer_check", "If you have already paid or shared an OTP, call 1930 at once", "पैसे दे चुके हैं या OTP बता दिया है, तो तुरंत 1930 पर फ़ोन कीजिए।", "If you already paid or shared an OTP, call 1930 at once."],
    ].flatMap(([kind, helper, quote, hi, en]) => {
      const row = c.answered().find((r) => r.helper.id === helper);
      return row && Words.hasQuote(quote, Words.flatten(row.result).join("\n")) ? [{ kind, result_id: row.id, quote, hi, en }] : [];
    });
    const over = c.answered().find((r) => r.helper.id === "fee_limit")?.result.overBy;
    const summary = over > 0
      ? [`माँगी गई रकम क़ानूनी हद से ${over.toLocaleString("en-IN")} रुपये ज़्यादा है।`, `The amount asked is Rs ${over.toLocaleString("en-IN")} over the legal limit.`]
      : ["जिन साइटों से पूछा, उन्होंने यह बताया।", "This is what the sites said."];
    if (!points.length || !c.showAnswer({ summary_hi: summary[0], summary_en: summary[1], points }).ok) c.fallback();
  }
}
