/**
 * What the server said, in words a player can be shown.
 *
 * The site answers a refused request with a short note written for
 * whoever is reading its logs: "cannot request from friends", "friend
 * list is full", "too late — that challenge expired". Those used to go
 * straight into a popup. This turns the ones a player can really reach
 * into a sentence, and anything it does not know into "That didn't
 * work", so nothing that reads like a log line reaches the screen.
 *
 * Only for DISPLAY. The code that branches on an error ("wrong secret",
 * "friend code taken") reads the server's own words, before this.
 */
const KNOWN: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/^cannot request from friends$/i, 'You two are already friends.'],
  [/^cannot request from (requested|sent|outgoing)$/i, "You've already asked them. They haven't answered yet."],
  [/^cannot request from (incoming|pending|received)$/i, 'They already asked you! Look under Wants to be your friend.'],
  [/^cannot request from blocked$/i, 'You blocked them. Unblock them first.'],
  [/^cannot \w+ from \w+$/i, "That didn't work. Pull down to refresh and try again."],
  [/^you cannot befriend yourself$/i, "That's your own code!"],
  [/^friend list is full$/i, 'Your friends list is full.'],
  [/^you can only challenge a friend$/i, 'You can only battle people on your friends list.'],
  [/^(.+) is not playing right now$/i, (m) => `${m[1]} isn't playing right now.`],
  [/^too late for a rematch$/i, "It's too late for a rematch."],
  [/(challenge|battle).*(expired|is over)|too late/i, 'That challenge ran out.'],
  [/^that battle is still on$/i, 'That battle is still going.'],
  [/busy right now|a lot of reports|cannot take a report/i, "We're busy right now. Try again in a minute."],
  [/^no connection$/i, 'No connection. Check your internet.'],
];

export function plainServerError(raw: string | null | undefined): string {
  const text = (raw ?? '').trim();
  if (!text) return "That didn't work. Try again.";
  for (const [pattern, words] of KNOWN) {
    const m = text.match(pattern);
    if (m) return typeof words === 'string' ? words : words(m);
  }
  // A sentence the app wrote itself, or the server wrote for a player:
  // it starts with a capital and ends like one. Anything else is a log
  // note ("not JSON", "could not save that", "which battle?").
  if (/^[A-Z]/.test(text) && /[.!?…]$/.test(text) && !text.includes('—')) return text;
  return "That didn't work. Try again.";
}
