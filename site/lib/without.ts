/** Takes out all of it, also what only comes together once something between its halves is gone. */
export function without(text: string, what: RegExp): string {
  let before;
  do {
    before = text;
    text = text.replace(what, "");
  } while (text !== before);
  return text;
}
