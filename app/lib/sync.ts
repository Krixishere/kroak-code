import { lang } from "@/lib/code/i18n";
import { together } from "@/lib/code/together";
import { copies } from "./copies";
import { native, type Member } from "./native";
import { forgetMe, meOf, syncMe } from "./profile";

/* The conversations in an account at krixishere.dev. How both sides come together is the site's own code: lib/code/together. */
const all = together<Member>({ key: () => "kroak:account", there: copies, also: syncMe, ended: () => native.accountOut() });
export const { account, sync } = all;

function begin(user: Member) {
  meOf(user.id);
  all.begin(user);
}
export async function wakeAccount() {
  all.start();
  const user = await native.account().catch(() => null);
  if (user) begin(user);
  account.set({ awake: true });
}
export const accountIn = async () => begin(await native.accountIn(lang() === "pl"));
/** The conversations stay, here and in the account. */
export async function accountOut() {
  account.set({ user: null, error: "", at: 0 });
  forgetMe();
  await native.accountOut();
}
export async function accountWipe() {
  await all.wipe();
  forgetMe();
  await native.accountOut();
}
