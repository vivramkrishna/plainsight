// Request catchers, tunnels and URL shorteners (Appendix E), read by D4. A host matches itself or any subdomain.
// `example.invalid` covers our own canaries (CANARY_HOST) so tests and demo pages exercise the catcher rule.

export const CATCHER_HOSTS: readonly string[] = [
  'webhook.site', 'requestbin.com', 'requestbin.net', 'pipedream.net', 'm.pipedream.net', 'hookbin.com', 'beeceptor.com',
  'requestcatcher.com', 'mockbin.org', 'ngrok.io', 'ngrok.app', 'ngrok-free.app', 'trycloudflare.com', 'loca.lt',
  'localtunnel.me', 'serveo.net', 'tunnelto.dev', 'burpcollaborator.net', 'oastify.com', 'interact.sh', 'oast.pro',
  'oast.live', 'oast.site', 'oast.online', 'oast.fun', 'oast.me', 'canarytokens.com', 'dnslog.cn', 'ceye.io', 'postb.in',
  'ptsv2.com', 'ptsv3.com', 'example.invalid',
];

export const SHORTENER_HOSTS: readonly string[] = ['bit.ly', 'tinyurl.com', 't.co', 'is.gd', 'rb.gy', 'goo.gl', 'cutt.ly', 'ow.ly', 'buff.ly', 'shorturl.at'];

/** Atlassian-owned hosts that are never "off-site" (§8.4 D4.OFFSITE_HIDDEN). */
export const ATLASSIAN_HOSTS: readonly string[] = ['atlassian.com', 'atlassian.net', 'jira.com', 'atl-paas.net', 'trello.com', 'bitbucket.org', 'statuspage.io', 'opsgenie.com'];

/** Brand names protected by D4.LOOKALIKE (§23.5); the site's own label is added at scan time. */
export const PROTECTED_BRANDS: readonly string[] = ['atlassian', 'jira', 'confluence', 'rovo', 'trello', 'bitbucket'];

/** Multi-part public suffixes for the approximate registrable-domain helper (documented as approximate). */
export const MULTI_PART_SUFFIXES: readonly string[] = [
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'org.au', 'co.in', 'net.in', 'org.in', 'com.br', 'com.mx', 'co.jp', 'ne.jp',
  'or.jp', 'co.nz', 'co.za', 'com.cn', 'com.sg', 'com.tr', 'com.ar', 'co.kr', 'com.hk', 'com.tw',
];
