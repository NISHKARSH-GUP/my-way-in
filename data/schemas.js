// Each helper's input rules, copied from its own site on 28 December 2026.
export default {
 "fee_limit": {
  "type": "object",
  "additionalProperties": false,
  "required": [
   "from",
   "to",
   "job",
   "asked"
  ],
  "properties": {
   "from": {
    "type": "string",
    "enum": [
     "IN",
     "PH",
     "NP",
     "BD",
     "LK",
     "ID",
     "PK",
     "VN"
    ],
    "description": "ISO code of the country the worker leaves."
   },
   "to": {
    "type": "string",
    "enum": [
     "AE",
     "SA",
     "QA",
     "KW",
     "OM",
     "BH",
     "MY",
     "SG",
     "HK",
     "TW",
     "JP",
     "KR",
     "IT",
     "GB"
    ],
    "description": "ISO code of the country of the job."
   },
   "job": {
    "type": "string",
    "enum": [
     "general",
     "domestic",
     "seafarer"
    ],
    "description": "domestic for housemaids, cleaners, nannies and carers in a home; seafarer for ship crew; general for all other jobs."
   },
   "asked": {
    "type": "number",
    "minimum": 0,
    "maximum": 1000000000,
    "description": "What the agency asks for, in the home country's currency. Never convert: ask the visitor for the amount in that currency."
   },
   "monthlyPay": {
    "type": "number",
    "minimum": 0,
    "maximum": 1000000000,
    "description": "Promised monthly pay in the home country's currency. Leave it out if unknown. The site says when it needs it."
   },
   "contractYears": {
    "type": "integer",
    "minimum": 1,
    "maximum": 3,
    "description": "Contract length in years, 3 for three or more. Leave it out if unknown. The site says when it needs it."
   }
  }
 },
 "offer_check": {
  "type": "object",
  "additionalProperties": false,
  "required": [
   "text"
  ],
  "properties": {
   "text": {
    "type": "string",
    "minLength": 10,
    "maxLength": 6000,
    "description": "The offer's words, in Tamil, English or Tanglish, as the visitor gave them."
   },
   "language": {
    "type": "string",
    "enum": [
     "ta",
     "en"
    ],
    "description": "The language for the sentences: ta if the visitor writes in Tamil or asks for Tamil, else en. Leave it out to use the offer's language. On Nijama's own page, the page picks it from the visitor's message."
   }
  }
 },
 "message_check": {
  "type": "object",
  "additionalProperties": false,
  "required": [
   "text"
  ],
  "properties": {
   "text": {
    "type": "string",
    "maxLength": 8000,
    "description": "Pass everything the visitor said about the message or call, whole and unshortened, in their own words: the full message text, or all of what the caller said. Never a single word."
   },
   "channel": {
    "type": "string",
    "enum": [
     "call",
     "sms",
     "whatsapp"
    ],
    "description": "How it came. Use call for a phone call."
   },
   "number": {
    "type": "string",
    "maxLength": 40,
    "description": "The sender's phone number exactly as the visitor gave it."
   },
   "numberKind": {
    "type": "string",
    "enum": [
     "ten_digit"
    ],
    "description": "Set ten_digit when the visitor says it was an ordinary 10-digit number but does not give the number."
   },
   "header": {
    "type": "string",
    "maxLength": 30,
    "description": "The SMS header as the visitor gave it, such as XY-ABCDEF-S."
   }
  }
 },
 "report_steps": {
  "type": "object",
  "additionalProperties": false,
  "required": [
   "situation"
  ],
  "properties": {
   "situation": {
    "type": "string",
    "enum": [
     "money_lost",
     "attempted_fraud",
     "spam_commercial",
     "intl_call_plus91",
     "unknown_connection"
    ],
    "description": "money_lost, attempted_fraud (no money lost), spam_commercial (unwanted promotional call or SMS), intl_call_plus91 (international call showing +91), unknown_connection (a mobile connection in the visitor's name they do not know)."
   },
   "incidentDate": {
    "type": "string",
    "maxLength": 20,
    "description": "YYYY-MM-DD the incident happened; for money lost, the transaction date. Use the date the visitor gave, or work it out from today's date as you know it."
   },
   "bankMessageDate": {
    "type": "string",
    "maxLength": 20,
    "description": "YYYY-MM-DD the visitor got the bank's message about the transaction, if they say."
   }
  }
 },
 "local_pay": {
  "type": "object",
  "additionalProperties": false,
  "required": [
   "work"
  ],
  "properties": {
   "work": {
    "type": "string",
    "enum": [
     "data_entry",
     "telecaller",
     "delivery",
     "driver",
     "accounts",
     "billing",
     "teaching",
     "nursing",
     "engineer",
     "it",
     "hr",
     "security",
     "housekeeping",
     "hotel",
     "tailoring",
     "beauty",
     "store",
     "trades",
     "production",
     "supervisor",
     "marketing",
     "sales",
     "office",
     "helper"
    ],
    "description": "The kind of work, the closest of: data_entry (data entry and typing), telecaller (telecaller and customer support), delivery (delivery), driver (driver), accounts (accounts), billing (billing and cashier), teaching (teacher and tutor), nursing (nurse and hospital work), engineer (engineer), it (computer and software), hr (hr and recruitment), security (security guard), housekeeping (housekeeping and cleaning), hotel (hotel, cook and kitchen), tailoring (tailoring and garments), beauty (beautician), store (store keeper and warehouse), trades (electrician, plumber, welder or technician), production (factory and machine work), supervisor (supervisor and manager), marketing (marketing and field work), sales (sales), office (office staff and reception), helper (helper, packing and loading)."
   },
   "place": {
    "type": "string",
    "maxLength": 60,
    "description": "A Tamil Nadu district or town, in English or Tamil, such as Madurai, Hosur or மதுரை. Leave it out for all of Tamil Nadu."
   }
  }
 },
 "young_rights": {
  "type": "object",
  "additionalProperties": false,
  "properties": {
   "query": {
    "type": "string",
    "maxLength": 200,
    "description": "A few English keywords for the visitor's situation, such as \"police refuse complaint parents\". Leave out to list every right in the topic."
   },
   "topic": {
    "type": "string",
    "enum": [
     "all",
     "police",
     "safety",
     "online",
     "school",
     "family",
     "help",
     "work"
    ],
    "description": "Limit to one topic, or all (the default)."
   }
  }
 },
 "berlin_registration": {
  "type": "object",
  "additionalProperties": false,
  "required": [
   "step",
   "group",
   "activity"
  ],
  "properties": {
   "step": {
    "type": "string",
    "enum": [
     "anmeldung"
    ],
    "description": "The step to read."
   },
   "group": {
    "type": "string",
    "enum": [
     "eu",
     "ch",
     "non_eu"
    ],
    "description": "eu for citizens of the EU, Iceland, Liechtenstein or Norway; ch for Swiss citizens; non_eu otherwise."
   },
   "activity": {
    "type": "string",
    "enum": [
     "employee",
     "student",
     "self_employed",
     "other"
    ],
    "description": "The person's main activity in Germany."
   }
  }
 }
}
