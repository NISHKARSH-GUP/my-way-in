// Starts the page, then the agent runtime. The page works without it, for the example.
import { App } from "./js/app.js";

/**
 * Boots the runtime and gives it this page's own permission card.
 */
export class Mount {
  static async start() {
    App.start();
    const status = document.querySelector("#assistant-status");
    const base = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
      const usual = engine.onActionConfirm;
      engine.onActionConfirm = (items) => Mount.confirm(items, usual);
      App.engine = engine;
      document.querySelector("#ns-key")?.setAttribute("data-agent-check", "key");
      document.querySelector("#ns-apply")?.setAttribute("data-agent-check", "key-save");
      status.textContent = App.needsKey()
        ? "To ask your own question, add an AI provider key below. It stays in this browser."
        : "The agents are ready.";
    } catch (error) {
      status.textContent = "The agents could not load. The example still works.";
      console.error("Agent startup failed", error);
    }
  }

  static confirm(items, usual) {
    const own = items.length === 1 && items[0].action === "ask_helpers" && items[0].origin === location.origin;
    return own ? App.askPermission(items[0].arguments.asks) : usual(items);
  }
}

if (typeof window !== "undefined") await Mount.start();
