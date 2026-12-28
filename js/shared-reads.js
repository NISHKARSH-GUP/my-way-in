// The reads that this site shares with other sites' agents. Neither uses AI or contacts anyone.
import { Words } from "./words.js";

/**
 * Lists checked agentic sites for an errand, and hides private details in a message.
 */
export class SharedReads {
  static TOPICS = ["job_abroad", "suspicious_message", "local_job", "rights", "moving_to_germany", "all"];

  static findHelpers(helpers, availability) {
    return {
      name: "find_helpers",
      description: "List real, independent agentic sites that can help with one kind of errand, what each does and the inputs it needs. Uses a saved list, so it contacts nobody. Call it before choosing a site.",
      effect: "read",
      availability,
      ...(availability === "bridge" ? { callerOrigins: ["*"] } : {}),
      inputSchema: {
        type: "object", additionalProperties: false, required: ["topic"],
        properties: { topic: { type: "string", enum: SharedReads.TOPICS, description: "job_abroad: an agent or offer for work in another country. suspicious_message: a strange call, SMS or WhatsApp. local_job: pay in Tamil Nadu. rights: a young person's rights. all: anything else." } },
      },
      execute: ({ topic }) => ({ ok: true, list_checked_on: helpers.checked, helpers: helpers.list(topic) }),
    };
  }

  /** This page hides details by itself, before its agents see a message, so only the bridge offers it. */
  static hidePrivateDetails() {
    return {
      name: "hide_private_details",
      description: "Hide private details in an Indian message before an AI or another site sees it: phone numbers, Aadhaar, PAN, passport and bank account numbers, UPI IDs, emails, OTPs. Reads Hindi and English, and digits in Indian scripts. Keeps amounts, dates and links, which a scam check needs. Does not hide names or addresses. Runs in the visitor's browser with fixed rules, and the text is not sent to a server or saved.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object", additionalProperties: false, required: ["text"],
        properties: { text: { type: "string", minLength: 1, maxLength: 8000, description: "The message, as the person wrote or received it." } },
      },
      execute: ({ text }) => {
        const { text: masked, hidden } = Words.mask(text);
        return { ok: true, text: masked, hidden_count: hidden, not_hidden: "Names and addresses remain. So can a detail written in an unusual form." };
      },
    };
  }
}
