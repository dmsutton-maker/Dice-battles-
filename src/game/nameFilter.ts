/**
 * Checking a name a player types for themselves.
 *
 * David, 11 Dec 2026, from the launch plan: "Let Android players type
 * their own name instead of 'New Player'". Game Center names iPhone
 * players and Apple moderates those aliases; a typed name has nobody
 * moderating it, and other families see it on friends lists and in
 * online battles, so it goes through this first.
 *
 * It is a SIMPLE filter, on purpose: letters, digits, spaces and a few
 * marks, a sensible length, and a short list of words a family game
 * should never show. It cannot catch everything, and it is not meant to
 * look clever: a refusal says plainly to pick another name.
 *
 * The blocked words are kept ROT13-encoded so this file reads cleanly in
 * a public repo. They are decoded once, at first use.
 */
import { stripEmoji } from './noEmoji';

export const NAME_MIN = 2;
export const NAME_MAX = 16;

const BLOCKED_ROT13 = [
  'shpx', 'fuvg', 'ovgpu', 'phag', 'qvpx', 'pbpx', 'chffl', 'nff', 'nefr',
  'qnza', 'uryy', 'onfgneq', 'fyhg', 'juber', 'cbea', 'frk', 'gvgf',
  'obbo', 'cravf', 'intvan', 'encr', 'xvyy', 'zheqre', 'anmv', 'uvgyre',
  'avttre', 'avttn', 'snt', 'cnxv', 'fcvp', 'puvax', 'ergneq', 'qbhpur',
  'jnax', 'gjng', 'cvff', 'penc', 'fghcvq', 'vqvbg', 'zbeba', 'qhzo',
  'ybfre',
];

/*
  Words where matching INSIDE another word would refuse ordinary names
  ("Cassie", "Hellen", "Dickens", "Essex", "Hancock", "Arsenal",
  "Grape", "Spice"), so they are only refused as a whole word.
*/
const WHOLE_WORD_ROT13 = new Set([
  'nff', 'uryy', 'qvpx', 'frk', 'gvgf', 'encr', 'xvyy', 'snt', 'qnza',
  'cvff', 'penc', 'qhzo', 'ybfre', 'obbo', 'pbpx', 'nefr', 'fcvp',
]);

function rot13(s: string): string {
  return s.replace(/[a-z]/g, (c) =>
    String.fromCharCode(((c.charCodeAt(0) - 97 + 13) % 26) + 97),
  );
}

let decoded: { anywhere: string[]; whole: Set<string> } | null = null;
function words() {
  if (!decoded) {
    const anywhere: string[] = [];
    const whole = new Set<string>();
    for (const w of BLOCKED_ROT13) {
      if (WHOLE_WORD_ROT13.has(w)) whole.add(rot13(w));
      else anywhere.push(rot13(w));
    }
    decoded = { anywhere, whole };
  }
  return decoded;
}

/** Undo the usual disguises: 5h1t, s.h.i.t. */
function unmask(s: string): string {
  return s
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4|@/g, 'a')
    .replace(/5|\$/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z ]/g, '');
}

/** And stretched letters: shiiiit. */
function collapse(s: string): string {
  return s.replace(/(.)\1+/g, '$1');
}

export type NameCheck = { ok: true; name: string } | { ok: false; problem: string };

export function checkTypedName(raw: string): NameCheck {
  const name = stripEmoji(raw).replace(/\s+/g, ' ').trim();
  if (name.length < NAME_MIN) return { ok: false, problem: 'That name is too short.' };
  if (name.length > NAME_MAX) {
    return { ok: false, problem: `Keep it to ${NAME_MAX} letters or fewer.` };
  }
  // Plain ranges rather than \p{L}: one less thing to trust Hermes on.
  if (!/^[A-Za-z0-9À-ÖØ-öø-ſ .'\-]+$/.test(name)) {
    return { ok: false, problem: 'Use letters and numbers only.' };
  }
  if (!/[A-Za-zÀ-ÖØ-öø-ſ]/.test(name)) return { ok: false, problem: 'A name needs some letters.' };
  if (name.toLowerCase() === 'new player') {
    return { ok: false, problem: 'Pick a name of your own.' };
  }

  const { anywhere, whole } = words();
  const plain = unmask(name);
  const joined = plain.replace(/ /g, '');
  const tokens = plain.split(' ').filter(Boolean);
  const bad =
    anywhere.some((w) => joined.includes(w) || collapse(joined).includes(collapse(w))) ||
    tokens.some((t) => whole.has(t)) ||
    whole.has(joined);
  if (bad) return { ok: false, problem: 'Please pick a different name.' };
  return { ok: true, name };
}
