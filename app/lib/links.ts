import { native } from "./native";
import { tr } from "@/lib/code/i18n";
import { toast } from "./toast";

/** In a browser a link can open a tab and a click can download. An app has neither, so both go to the system. */
export function patchLinks() {
  document.addEventListener(
    "click",
    (e) => {
      const link = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
      if (!link || link.hasAttribute("download") || !/^(https?|mailto):/.test(link.href) || new URL(link.href).host === location.host) return;
      e.preventDefault();
      void native.open(link.href).catch((x) => toast.error(String(x)));
    },
    true,
  );
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (!this.download || !/^(blob|data):/.test(this.href)) return click.call(this);
    const name = this.download;
    // Read at once: the address may be let go of a moment later.
    void fetch(this.href)
      .then((r) => r.arrayBuffer())
      .then((b) => native.save(name, new Uint8Array(b)))
      .then((saved) => saved && toast(tr("Saved")))
      .catch((x) => toast.error(typeof x === "string" ? x : tr("It didn’t work. Try again.")));
  };
}
