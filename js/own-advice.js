// The few warnings this page gives by itself, when the sites it asks can miss a danger or do
// not cover a country. Fixed words and official sources, no AI. The page says they are its own.
import { Amounts } from "./amounts.js";
import { Words } from "./words.js";

/**
 * Finds a fake police call, a demand for money, and a job in a country the fee check does not
 * cover, from the person's own words.
 */
export class OwnAdvice {
  static LIMIT = 35400;
  static PIB = { name: "Press Information Bureau: No agency arrests anyone on a video call", href: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2355644" };
  static CYBERCRIME = { name: "National Cyber Crime Reporting Portal", href: "https://cybercrime.gov.in" };
  static GAZETTE = { name: "The Gazette of India, on eMigrate", href: "https://emigrate.gov.in/assets/pdfs/staticdocuments/wn/Gazetted_Notification.pdf" };
  static EMIGRATE = { name: "eMigrate, Government of India", href: "https://emigrate.gov.in" };

  static point(kind, site, quote, hi, en) { return { kind, site, quote, hi, en, own: true }; }

  static NO_ARREST = OwnAdvice.point("reason", "PIB, Government of India", "The CBI, police, customs, ED and judges do not arrest anyone on a video call.", "पुलिस, CBI या जज वीडियो कॉल पर किसी को गिरफ़्तार नहीं करते।", "The police, the CBI and judges do not arrest anyone on a video call.");
  static HANG_UP = OwnAdvice.point("step", "PIB, Government of India", "Disconnect the call and tell a family member.", "फ़ोन काट दीजिए और घर में किसी को बताइए।", "Hang up and tell someone in your family.");
  static NO_MONEY = OwnAdvice.point("step", "PIB, Government of India", "Do not pay, and do not share an OTP, PIN or bank details.", "पैसे मत दीजिए। OTP, PIN या बैंक की जानकारी मत बताइए।", "Do not pay. Do not share an OTP, PIN or bank details.");
  static CALL_1930 = OwnAdvice.point("step", "PIB, Government of India", "Online financial fraud 1930 (National Cyber Crime Helpline)", "1930 पर फ़ोन करके शिकायत कीजिए। पैसे दे चुके हैं, तो अभी कीजिए।", "Call 1930 to report it. If you have already paid, call now.");
  static FEE_LIMIT = OwnAdvice.point("reason", "The Gazette of India", "No recruiting agent shall collect from the worker the service charges more than a maximum of thirty thousand rupees", "भारत के क़ानून में एजेंट 30,000 रुपये और GST, यानी 35,400 रुपये से ज़्यादा फ़ीस नहीं ले सकता।", "Under Indian law an agent may charge at most Rs 30,000 plus GST, which makes Rs 35,400.");

  /** Lower case, without the marks people leave out, so spellings compare. */
  static plain(text) { return Words.asciiDigits(text).toLowerCase().normalize("NFD").replace(/\u093C/g, "").replace(/ँ/g, "ं").replace(/\s+/g, " "); }

  static OFFICER = "(?:पुलिस|सीबीआई|\\bcbi\\b|क्राइम ब्रांच|crime branch|कस्टम|customs|\\bpolice|\\bpulis|नारकोटिक्स|narcotics|\\bncb\\b|\\btrai\\b|ट्राई|साइबर सेल|cyber cell|\\bed (?:officer|office|se|ka)\\b|enforcement directorate|\\bjudge\\b|जज)(?! (?:station|verification|clearance|complaint|certificate|स्टेशन|थान|वेरिफिकेशन|क्लीयरेंस|को |में ))";
  /** An officer who calls, comes or threatens. Going to the police oneself is different. */
  static THREAT = new RegExp([
    `${OwnAdvice.OFFICER}[^.।\\n]{0,30}(?:आएगी|आयेगी|आएगा|आ रह|आने वाल|आ जाएगी|पकड|उठा ले|भेज देंगे|बोल रह|बात कर रह|का फोन|का कॉल|से फोन|से कॉल|ने फोन|ने कॉल|aa rah|aayeg|aaeg|ayeg|aa jayeg|pakad|bol rah|baat kar rah|ka phone|ka call|se call|se phone|ne call|ne phone)`,
    `${OwnAdvice.OFFICER}(?: \\w+){0,3} (?:is|are|will|was|were|has|have|called|calling|calls|says|said|told|coming|come)\\b(?! (?:not|never)\\b)`,
    "\\b(?:from|this is) (?:the )?(?:\\w+ )?(?:police|cbi|customs|crime branch|cyber cell|narcotics|trai)\\b",
    "गिरफ्तार|अरेस्ट|\\barrest|वारंट|\\bwarrant\\b",
  ].join("|"));
  static HOOK = /आधार|aadh?aa?r|\badhar|(?:^|\s)सिम(?:\s|$)|\bsim\b|पार्सल|parcel|कूरियर|courier|मनी लॉन्ड|money launder|ड्रग|\bdrugs?\b|(?:^|\s)केस(?:\s|$)|\bcase\b|एफआईआर|\bfir\b|वारंट|\bwarrant\b|बैंक खात|bank account/;
  static MISUSED = /(?:आधार|सिम|पार्सल|aadh?aa?r|adhar|\bsim\b|parcel)[^.।\n]{0,40}(?:गलत|मिसयूज|दुरुपयोग|अपराध|ड्रग|misus|galat|illegal|crime|drugs)/;
  static HOLD = /(?:कॉल|फोन|वीडियो|call|phone|video)[^.।\n]{0,20}(?:मत काट|न काट|ना काट|काटना मत|mat kaat|mat kat|na kaat)|(?:do not|don'?t|dont|never) (?:cut|disconnect|hang up|end|leave)|(?:किसी को|kisi ko)[^.।\n]{0,12}(?:मत बता|न बता|ना बता|mat bata)|(?:do not|don'?t|dont) tell (?:any|your)|वीडियो कॉल|video call/;
  static MONEY = /(?:पैसे|पैसा|रुपये|रुपए|रुपया|रकम|जुर्माना|paise|paisa|rupees|rupaye|\brs\b)[^.।\n]{0,25}(?:भेज|ट्रांसफर|जमा कर|मांग|दे दो|दो वरना|देने होंगे|देने पडेंगे|bhej|transfer|maang|mang rah|de do|jama kar)|\b(?:send|transfer|deposit|pay)\b[^.\n]{0,25}(?:money|rs\b|rupees|₹|\d|fine|amount|fee)|(?:asking for|wants?|demand\w*)[^.\n]{0,15}(?:money|rs\b|rupees|₹)/;
  static DIGITAL_ARREST = /डिजिटल अरेस्ट|digital arrest/;

  static fakePolice(text) {
    const t = OwnAdvice.plain(text);
    if (OwnAdvice.DIGITAL_ARREST.test(t)) return true;
    const pressed = OwnAdvice.HOLD.test(t) || OwnAdvice.MONEY.test(t);
    return OwnAdvice.THREAT.test(t) ? pressed || OwnAdvice.HOOK.test(t) : OwnAdvice.MISUSED.test(t) && pressed;
  }

  static asksForMoney(text) { return OwnAdvice.MONEY.test(OwnAdvice.plain(text)); }

  /** Countries the fee check covers, as people write them. */
  static COVERED = /दुबई|यूएई|अबू ?धाबी|शारजाह|सऊदी|साउदी|रियाद|जेद्दा|कतर|कुवैत|ओमान|मस्कट|बहरीन|मलेशिया|सिंगापुर|हांगकांग|ताइवान|जापान|कोरिया|इटली|ब्रिटेन|इंग्लैंड|लंदन|\b(?:dubai|uae|u\.a\.e|emirates|abu dhabi|sharjah|saudi|riyadh|jeddah|qatar|doha|kuwait|oman|muscat|bahrain|malaysia|singapore|hong ?kong|taiwan|japan|korea|italy|uk|britain|england|london)\b/;
  /** Other countries that offers name: Hindi spellings, English names, and the names to show. */
  static OTHERS = [
    ["कनाडा|कैनेडा", "canada", "कनाडा", "Canada"], ["अमेरिका|अमरीका|यूएसए", "usa|america|united states", "अमेरिका", "the USA"],
    ["ऑस्ट्रेलिया|आस्ट्रेलिया", "australia", "ऑस्ट्रेलिया", "Australia"], ["न्यूजीलैंड|न्यूजीलैण्ड", "new zealand", "न्यूज़ीलैंड", "New Zealand"],
    ["जर्मनी", "germany", "जर्मनी", "Germany"], ["रूस|रशिया", "russia", "रूस", "Russia"], ["पोलैंड|पोलैण्ड", "poland", "पोलैंड", "Poland"],
    ["रोमानिया", "romania", "रोमानिया", "Romania"], ["क्रोएशिया", "croatia", "क्रोएशिया", "Croatia"], ["सर्बिया", "serbia", "सर्बिया", "Serbia"],
    ["पुर्तगाल", "portugal", "पुर्तगाल", "Portugal"], ["इजराइल|इजरायल|इस्राइल", "israel", "इज़राइल", "Israel"], ["जॉर्डन|जोर्डन", "jordan", "जॉर्डन", "Jordan"],
    ["इराक", "iraq", "इराक़", "Iraq"], ["लीबिया", "libya", "लीबिया", "Libya"], ["कंबोडिया|कम्बोडिया", "cambodia", "कंबोडिया", "Cambodia"],
    ["थाईलैंड|थाइलैंड", "thailand", "थाईलैंड", "Thailand"], ["म्यांमार", "myanmar", "म्यांमार", "Myanmar"], ["लाओस", "laos", "लाओस", "Laos"],
    ["वियतनाम", "vietnam", "वियतनाम", "Vietnam"], ["मालदीव", "maldives", "मालदीव", "the Maldives"], ["मॉरीशस|मारीशस", "mauritius", "मॉरीशस", "Mauritius"],
    ["फ्रांस", "france", "फ़्रांस", "France"], ["स्पेन", "spain", "स्पेन", "Spain"], ["ग्रीस|यूनान", "greece", "ग्रीस", "Greece"], ["साइप्रस", "cyprus", "साइप्रस", "Cyprus"],
    ["माल्टा", "malta", "माल्टा", "Malta"], ["हंगरी", "hungary", "हंगरी", "Hungary"], ["तुर्की", "turkey", "तुर्की", "Turkey"], ["आयरलैंड", "ireland", "आयरलैंड", "Ireland"],
    ["नीदरलैंड|हॉलैंड", "netherlands|holland", "नीदरलैंड", "the Netherlands"], ["दक्षिण अफ्रीका|साउथ अफ्रीका", "south africa", "दक्षिण अफ़्रीका", "South Africa"], ["चीन", "china", "चीन", "China"],
    ["किसी और देश|यूरोप", "another country|europe", "उस देश", "that country"],
  ].map(([hindi, english, hi, en]) => ({ pattern: new RegExp(`(?<![\\p{L}\\p{M}])(?:${hindi})(?![\\p{L}\\p{M}])|\\b(?:${english})\\b`, "u"), hi, en }));
  static JOB = /नौकरी|जॉब|काम|मजदूर|ड्राइवर|रोजगार|भर्ती|एजेंट|\b(?:agents?|jobs?|work|worker|vacancy|naukri|kaam|recruit\w*|driver|hiring)\b/;
  static PAYS_WAGES = /तनख्वाह|वेतन|सैलरी|पगार|कमाई|महीने|salary|wages?\b|per month|monthly|tankh?wah|sailary/;
  static FEE = /फीस|मांग|शुल्क|\bfees?\b|charg|asking|asks|wants|demand|\bpay\b|maang|mang rah/;

  /**
   * Name the country of the job when the fee check does not cover it.
   *
   * :return: {hi, en}, or null when a covered country, or none, was named.
   */
  static uncovered(text) {
    const t = OwnAdvice.plain(text);
    if (!OwnAdvice.JOB.test(t) || OwnAdvice.COVERED.test(t)) return null;
    return OwnAdvice.OTHERS.find((c) => c.pattern.test(t)) || null;
  }

  /** The fee asked, only when one amount was said and it cannot be a wage. */
  static feeAsked(text) {
    const t = OwnAdvice.plain(text);
    const said = Amounts.said(text).filter((n) => n >= 1000 && !(n >= 1990 && n <= 2100));
    return said.length === 1 && OwnAdvice.FEE.test(t) && !OwnAdvice.PAYS_WAGES.test(t) ? said[0] : null;
  }

  /**
   * Work out what the page adds by itself.
   *
   * :param text: Everything the person said, with private details hidden.
   * :param level: The strongest verdict of the sites.
   * :param silent: True when the person allowed the fee check and it gave no answer.
   * :return: null, or {level, headline, summary, points, links, note, fee}.
   */
  static find(text, level, silent = false) {
    if (OwnAdvice.fakePolice(text)) {
      return {
        kind: "police", level: "stop",
        headline: { hi: "रुकिए। फ़ोन काट दीजिए और पैसे मत दीजिए।", en: "Stop. Hang up and do not pay." },
        summary: { hi: "पुलिस या जाँच का डर दिखाकर पैसे माँगना ठगी का जाना-पहचाना तरीक़ा है।", en: "Using fear of the police or an investigation to get money is a well-known fraud." },
        points: [OwnAdvice.NO_ARREST, OwnAdvice.HANG_UP, OwnAdvice.NO_MONEY, OwnAdvice.CALL_1930], links: [OwnAdvice.PIB, OwnAdvice.CYBERCRIME],
        note: { hi: "यह चेतावनी इस पेज की अपनी है। यह आपकी बात और भारत सरकार की सूचना पर बनी है।", en: "This warning is this page's own. It comes from what you said and a Government of India notice." },
      };
    }
    const country = OwnAdvice.uncovered(text);
    if (country || silent) {
      const asked = OwnAdvice.feeAsked(text);
      const over = asked > OwnAdvice.LIMIT;
      return {
        kind: "limit", level: over ? "stop" : "careful",
        headline: over ? { hi: "रुकिए। माँगी गई रकम भारत की क़ानूनी हद से ज़्यादा है।", en: "Stop. The amount asked is over India's legal limit." } : { hi: "संभलकर। पहले जाँच कीजिए।", en: "Be careful. Check first." },
        points: [OwnAdvice.FEE_LIMIT], links: [OwnAdvice.GAZETTE, OwnAdvice.EMIGRATE], fee: asked ? { limit: OwnAdvice.LIMIT, asked } : null,
        note: country
          ? { hi: `फ़ीस जाँचने वाली साइट में ${country.hi} के नियम नहीं हैं। इसलिए यहाँ सिर्फ़ भारत की हद दिखाई है।`, en: `The fee check does not cover ${country.en}. This page shows only India's limit.` }
          : { hi: "फ़ीस जाँचने वाली साइट से जवाब नहीं मिला। इसलिए यहाँ सिर्फ़ भारत की हद दिखाई है।", en: "The fee check did not answer. This page shows only India's limit." },
      };
    }
    if (level === "unproven" && OwnAdvice.asksForMoney(text)) {
      return {
        kind: "money", level: "careful",
        headline: { hi: "संभलकर। पैसे भेजने से पहले ख़ुद जाँच कीजिए।", en: "Be careful. Check for yourself before any money is sent." },
        points: [OwnAdvice.NO_MONEY, OwnAdvice.CALL_1930], links: [OwnAdvice.PIB, OwnAdvice.CYBERCRIME],
        note: { hi: "साइट को ठगी का निशान नहीं मिला, पर इसमें पैसे माँगे गए हैं। यह चेतावनी इस पेज की अपनी है।", en: "The site found no sign of fraud, but the message asks for money. This warning is this page's own." },
      };
    }
    return null;
  }
}
