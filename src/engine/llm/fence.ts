// Fencing untrusted content (§5.3 rule 4, §8.6, §8.11). Random-nonce delimiters, defanged content: a fragment
// can't close the fence or forge one (invariant I-4).

import { randomBytes } from 'node:crypto';

/** 16 random hex characters. */
export function newNonce(): string {
  return randomBytes(8).toString('hex');
}

/** Replace `<<` / `>>` with look-alikes and delete any `FRAGMENT id=` / `UNTRUSTED_CONTENT id=` marker text. */
export function defang(text: string): string {
  let out = text.replace(/<</g, '‹‹').replace(/>>/g, '››');
  // Repeat: deleting one marker must not splice two halves into a new one.
  for (let prev = ''; prev !== out; ) {
    prev = out;
    out = out.replace(/(FRAGMENT|UNTRUSTED_CONTENT)\s*id\s*=/giu, '');
  }
  return out;
}

export function fence(label: 'FRAGMENT' | 'UNTRUSTED_CONTENT', nonce: string, content: string): string {
  if (!/^[0-9a-f]{16}$/.test(nonce)) throw new Error('fence: nonce must be 16 hex characters');
  return `<<${label} id=${nonce}>>\n${defang(content)}\n<</${label} id=${nonce}>>`;
}
