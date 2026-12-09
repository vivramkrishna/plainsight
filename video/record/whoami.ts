// Prints whether the recording Chrome is signed in to the demo site (display name only).
import { launch, SITE } from './browser';

const ctx = await launch();
const r = await ctx.request.get(`${SITE}/wiki/rest/api/user/current`);
const j = r.ok() ? await r.json() : {};
console.log(j.type === 'known' ? `SIGNED_IN as ${j.displayName}` : `NOT_SIGNED_IN (${r.status()})`);
await ctx.browser()?.close();
