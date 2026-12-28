// Real, independent agentic sites, chosen by hand. See README.md.
export default {
  "checked": "2026-12-28",
  "note": "Real, independent sites from the public Agentic Websites list. We don't run them. Their owners did nothing to appear here.",
  "helpers": [
    {
      "id": "fee_limit", "topics": ["job_abroad"], "function": "calculate_limit",
      "site": "Before You Pay", "base": "https://check-before-you-pay.vercel.app/",
      "hi": "विदेश की नौकरी के लिए एजेंट कितनी फ़ीस माँग सकता है, यह क़ानून से मिलाता है",
      "what": "Compares the fee an agency asks for a job abroad with the legal limit, and quotes the law of both countries.",
      "use": "Needs the country of the job and the fee in rupees. from is IN for a person in India. Use general unless it is housework in a home or ship crew.",
      "assume": { "from": "IN", "job": "general" },
      "fields": {
        "from": { "hi": "आप किस देश से जा रहे हैं", "en": "Country you leave", "values": { "IN": "भारत" } },
        "to": { "hi": "नौकरी किस देश में है", "en": "Country of the job", "values": { "AE": "दुबई / यूएई", "SA": "सऊदी अरब", "QA": "क़तर", "KW": "कुवैत", "OM": "ओमान", "BH": "बहरीन", "MY": "मलेशिया", "SG": "सिंगापुर", "HK": "हांगकांग", "TW": "ताइवान", "JP": "जापान", "KR": "दक्षिण कोरिया", "IT": "इटली", "GB": "ब्रिटेन" } },
        "job": { "hi": "काम किस तरह का है", "en": "Kind of work", "values": { "general": "आम काम", "domestic": "किसी के घर में काम", "seafarer": "जहाज़ पर काम" } },
        "asked": { "hi": "कितने रुपये माँगे गए", "en": "Rupees asked for" },
        "monthlyPay": { "hi": "महीने की तनख़्वाह", "en": "Monthly pay" },
        "contractYears": { "hi": "कितने साल का काम", "en": "Contract years" }
      },
      "verdict": {
        "path": "verdict",
        "map": { "over": { "level": "stop", "hi": "रुकिए। माँगी गई फ़ीस क़ानूनी हद से ज़्यादा है।", "en": "Stop. The fee asked is over the legal limit." } },
        "careful_if": "employerMustPay",
        "careful": { "level": "careful", "hi": "संभलकर। उस देश में यह ख़र्च मालिक को देना होता है।", "en": "Be careful. In that country the employer must pay these costs." }
      },
      "links": [["destinationRule.source", "destinationRule.sourceName"], ["homeRule.source", "homeRule.sourceName"], ["licenceCheck.url", "licenceCheck.name"], ["complaint.url", "complaint.name"]]
    },
    {
      "id": "offer_check", "topics": ["job_abroad", "suspicious_message"], "function": "check_offer_text",
      "site": "Nijama?", "base": "https://nijama.tnjobs.site/",
      "hi": "नौकरी के संदेश में ठगी के निशान ढूँढता है",
      "what": "Checks the words of a job offer for signs of a job scam, with fixed rules. Built for Tamil Nadu, but it reads any English offer.",
      "use": "Reads English and Tamil only. If the person's words are in Hindi or Hinglish, put a faithful English translation of the whole offer in text. If they are already in English, put @message. Set language to en.",
      "reads_english_only": true,
      "assume": { "text": "@message", "language": "en" },
      "fields": { "text": { "hi": "नौकरी का संदेश", "en": "The job offer" }, "language": { "hi": "जवाब की भाषा", "en": "Language of the answer", "values": { "en": "अंग्रेज़ी" } } },
      "verdict": {
        "path": "verdict",
        "map": {
          "do_not_pay": { "level": "stop", "hi": "रुकिए। पैसे मत दीजिए।", "en": "Stop. Do not pay." },
          "be_careful": { "level": "careful", "hi": "संभलकर। पहले जाँच कीजिए।", "en": "Be careful. Check first." },
          "no_warning_signs": { "level": "unproven" }
        }
      },
      "links": []
    },
    {
      "id": "message_check", "topics": ["suspicious_message", "job_abroad"], "function": "check_message",
      "site": "Asli ya Nakli?", "base": "https://mrityunjay1199.github.io/asli-ya-nakli-web/",
      "hi": "शक वाले कॉल, SMS या WhatsApp संदेश को सरकारी नियमों से मिलाता है",
      "what": "Checks a suspicious Indian call, SMS or WhatsApp message against official TRAI, DoT, RBI and MHA rules.",
      "use": "Best for fake police, bank, KYC, parcel or phone-connection messages. For a job offer use offer_check instead. Put @message in text.",
      "assume": { "text": "@message" },
      "fields": { "text": { "hi": "आपका संदेश", "en": "Your message" }, "channel": { "hi": "संदेश कैसे आया", "en": "How it came", "values": { "call": "फ़ोन कॉल", "sms": "SMS", "whatsapp": "WhatsApp" } }, "header": { "hi": "भेजने वाले का नाम", "en": "Sender name" } },
      "verdict": {
        "path": "verdict",
        "map": {
          "do_not_respond": { "level": "stop", "hi": "रुकिए। जवाब मत दीजिए।", "en": "Stop. Do not respond." },
          "be_careful": { "level": "careful", "hi": "संभलकर। पहले जाँच कीजिए।", "en": "Be careful. Check first." },
          "no_signs_found": { "level": "unproven" }
        }
      },
      "links": []
    },
    {
      "id": "report_steps", "topics": ["suspicious_message", "job_abroad"], "function": "get_report_steps",
      "site": "Asli ya Nakli?", "base": "https://mrityunjay1199.github.io/asli-ya-nakli-web/",
      "hi": "ठगी की शिकायत कहाँ और कैसे करनी है, यह बताता है",
      "what": "Gives India's official steps for reporting fraud, with phone numbers and deadlines.",
      "use": "Use when money was already paid (money_lost) or the person asks where to report (attempted_fraud).",
      "fields": { "situation": { "hi": "क्या हुआ", "en": "What happened", "values": { "money_lost": "पैसे चले गए", "attempted_fraud": "ठगी की कोशिश हुई", "spam_commercial": "बेकार के प्रचार", "intl_call_plus91": "विदेश से +91 वाला कॉल", "unknown_connection": "मेरे नाम पर अनजान नंबर" } }, "incidentDate": { "hi": "किस तारीख़ को", "en": "Date" }, "bankMessageDate": { "hi": "बैंक का संदेश कब आया", "en": "Date of the bank's message" } },
      "links": [["steps.0.value", "steps.0.label.en"], ["steps.1.value", "steps.1.label.en"]]
    },
    {
      "id": "local_pay", "topics": ["local_job"], "function": "salary_for_work",
      "site": "TNJobs Pay", "base": "https://pay.tnjobs.site/",
      "hi": "तमिलनाडु में किस काम की कितनी तनख़्वाह है, यह बताता है",
      "what": "Real pay for a kind of work in Tamil Nadu, from jobs open now.",
      "use": "Tamil Nadu only. Say so if the person is somewhere else.",
      "fields": { "work": { "hi": "कौन सा काम", "en": "Kind of work" }, "place": { "hi": "तमिलनाडु में कौन सी जगह", "en": "Place in Tamil Nadu" } },
      "links": [["see_jobs", "work_name"]]
    },
    {
      "id": "young_rights", "topics": ["rights"], "function": "search_rights",
      "site": "Haq", "base": "https://haq-rights.netlify.app/",
      "hi": "बच्चों और छात्रों के क़ानूनी अधिकार बताता है",
      "what": "Indian legal rights of young people and students: police, safety, online, school, family, work.",
      "use": "Give a few English keywords in query. If count is 0, only its free legal aid number applies.",
      "fields": { "query": { "hi": "किस बारे में", "en": "About" }, "topic": { "hi": "विषय", "en": "Topic", "values": { "all": "सब", "police": "पुलिस", "safety": "सुरक्षा", "online": "ऑनलाइन", "school": "स्कूल", "family": "परिवार", "help": "मदद", "work": "काम" } } },
      "links": []
    },
    {
      "id": "berlin_registration", "topics": ["moving_to_germany"], "function": "get_requirements",
      "site": "Ankommen registration guide", "base": "https://ankommen-registration.pages.dev/",
      "hi": "जर्मनी में पता दर्ज कराने के नियम बताता है",
      "what": "Registering an address in Germany: deadline, documents and how it works in Berlin.",
      "use": "step is always anmeldung. A person with an Indian passport is non_eu.",
      "fields": { "step": { "hi": "काम", "en": "Step", "values": { "anmeldung": "पता दर्ज कराना" } }, "group": { "hi": "पासपोर्ट कहाँ का", "en": "Passport", "values": { "eu": "यूरोपीय संघ", "ch": "स्विट्ज़रलैंड", "non_eu": "यूरोप के बाहर" } }, "activity": { "hi": "आप क्या करते हैं", "en": "What you do", "values": { "employee": "नौकरी", "student": "पढ़ाई", "self_employed": "अपना काम", "other": "कुछ और" } } },
      "links": []
    }
  ]
}
