// Masks secret-looking strings in stored evidence (Appendix G). Not a feature: it only keeps the findings table
// from holding a live credential someone pasted into a page. Keeps the first and last 4 characters.

const PATTERNS: readonly RegExp[] = [
  /AKIA[0-9A-Z]{16}/g,
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]{0,4000}?(-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /ghp_[A-Za-z0-9]{36}/g,
  /xox[baprs]-[A-Za-z0-9-]{10,}/g,
  /ATATT[A-Za-z0-9_\-=]{20,}/g,
  /(?<=\b(?:key|token|secret|password|passwd|api[_-]?key)\b[^A-Za-z0-9\n]{0,6})[A-Fa-f0-9]{32,}/gi,
];

export function maskToken(s: string): string {
  if (s.length <= 8) return '*'.repeat(s.length);
  return `${s.slice(0, 4)}${'*'.repeat(Math.min(s.length - 8, 24))}${s.slice(-4)}`;
}

export function maskSecrets(text: string): string {
  let out = text;
  for (const re of PATTERNS) out = out.replace(re, (m) => maskToken(m));
  return out;
}
