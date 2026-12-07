// Time helpers shared by the Forge side: one day in milliseconds and the UTC calendar day.

export const DAY_MS = 86_400_000;

/** The UTC date of `ms` as yyyy-mm-dd (daily budget keys, nightly run ids). */
export const utcDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
