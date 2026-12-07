// Best-effort steps (a label, a provenance lookup, a follow-up rescan) must not fail the main action, but their
// failures should still show in the Forge logs instead of vanishing.

/** A `.catch` handler that logs a short warning and resolves to undefined. */
export const warnOnly = (what: string) => (e: unknown): undefined => {
  console.warn(`${what} failed: ${(e as Error)?.name ?? 'Error'} ${String((e as Error)?.message ?? e).slice(0, 160)}`);
  return undefined;
};
