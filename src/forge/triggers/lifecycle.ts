// Install / upgrade lifecycle trigger. Owner: Claude. Phase 2 runs SQL migrations and seeds default settings here.

export async function handler(event: { eventType?: string }): Promise<void> {
  console.log(`plainsight lifecycle: ${event.eventType ?? 'unknown event'}`);
}
