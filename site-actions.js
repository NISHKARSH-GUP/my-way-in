// Registers what this page's agents can do. agent-manifest.json loads this module.
import { App } from "./js/app.js";
import { SharedReads } from "./js/shared-reads.js";

const text = (maxLength, description) => ({ type: "string", minLength: 1, maxLength, description });
const object = (properties, required = Object.keys(properties)) => ({ type: "object", additionalProperties: false, required, properties });

/**
 * The page's operations as agent actions. The rules live in js/case.js, not here.
 */
class SiteActions {
  static registerActions(actions) {
    const c = App.case;
    const add = (name, effect, description, inputSchema, execute, more = {}) => actions.register({ name, effect, description, inputSchema, execute, ...more });

    add("get_case", "read",
      "Read what the person has said so far and which sites were already asked. Call it first in every turn. Changes nothing.",
      object({}), () => c.getState());

    actions.register(SharedReads.findHelpers(c.helpers, "local-only"));

    add("show_question", "write",
      "Show the person ONE short question on the screen, when a site needs a fact they have not given. Never ask for something they already said, or for a name, number, address, password or OTP. End your turn after it.",
      object({
        hi: text(160, "The question in very simple spoken Hindi, in Devanagari."),
        en: text(160, "The same question in English."),
        choices: {
          type: "array", maxItems: 6, description: "Big buttons, when the answer is one of a few. Leave out for a free answer.",
          items: object({ hi: text(40, "Button in Hindi."), en: text(40, "Button in English.") }),
        },
      }, ["hi", "en"]),
      (a) => c.showQuestion(a));

    add("ask_helpers", "irreversible",
      "Ask one, two or three sites at once. The page first shows the person each site and exactly what would be sent, and they choose. Call website_find_helpers first. Returns only a status for each site. The answers go to the reader agent.",
      object({
        asks: {
          type: "array", minItems: 1, maxItems: 3,
          items: object({
            helper: text(60, "The helper id from website_find_helpers."),
            values: {
              type: "array", maxItems: 12,
              items: object({
                field: text(60, "An input's field name."),
                value: text(8000, "Its value as text. Use an option's exact code for a field with options, plain digits for a number, and @message to send the person's own message unchanged."),
              }),
            },
          }),
        },
      }),
      (a) => c.askHelpers(a.asks), { timeoutMs: 60000 });

    add("read_results", "read",
      "Read what the asked sites answered, in their own words. Changes nothing.",
      object({}), () => c.readResults());

    add("show_answer", "write",
      "Show the answer on the screen. The page itself writes the headline warning. It refuses a quote or a number that is not in the site's answer: fix it and call again.",
      object({
        summary_hi: text(300, "One or two short sentences in simple spoken Hindi: what this means for the person."),
        summary_en: text(300, "The same in English."),
        points: {
          type: "array", minItems: 1, maxItems: 6, description: "Most important first: 1-3 reasons, then 1-3 steps.",
          items: object({
            kind: { type: "string", enum: ["reason", "step"] },
            result_id: text(10, "Which result it comes from, such as r1."),
            quote: text(400, "A sentence copied exactly from that result, in its own language."),
            hi: text(260, "What it says, in simple spoken Hindi. Keep amounts, dates and phone numbers as digits."),
            en: text(260, "The same in English."),
          }),
        },
      }),
      (a) => c.showAnswer(a));
  }
}

export const registerActions = SiteActions.registerActions;
