// The one read that this page's agents and other sites' agents both use.
/**
 * Lists checked agentic sites that can help with an errand.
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
}
