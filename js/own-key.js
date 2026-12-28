// A visitor may use their own AI key. This page keeps it for one tab only.
/**
 * The kit saves a key in the browser for good. This page clears that copy, and keeps the one
 * in the tab's session storage, which the browser deletes when the tab is closed.
 */
export class OwnKey {
  static SAVED = "nsweb-byok-profiles-v1";
  static COOKIE = "nsweb_byok_profiles_v1";
  static TAB = ["nsweb-byok-router", "nsweb-byok-model", "nsweb-byok-tab-key", "nsweb-byok-key"];

  /** Remove the lasting copy, now and each time the kit may have written one. */
  static keepToThisTab() {
    OwnKey.forgetSaved();
    addEventListener("pagehide", OwnKey.forgetSaved);
    document.addEventListener("click", (e) => { if (e.target.closest?.("#agent-app")) setTimeout(OwnKey.forgetSaved, 0); });
  }

  static forgetSaved() {
    try { localStorage.removeItem(OwnKey.SAVED); } catch { /* storage is off */ }
    document.cookie = `${OwnKey.COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
  }

  /** Delete the visitor's key at once and go back to the site's own. */
  static remove() {
    for (const name of OwnKey.TAB) sessionStorage.removeItem(name);
    OwnKey.forgetSaved();
    location.reload();
  }
}
