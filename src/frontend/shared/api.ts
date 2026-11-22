// Typed resolver calls (contract.ts). The UI calls only these names.
import { invoke } from '@forge/bridge';
import type { Fail, Req, Res, ResolverName } from '../../forge/resolvers/contract';

export async function call<N extends ResolverName>(name: N, payload: Req<N>): Promise<Res<N>> {
  try {
    return (await invoke(name, payload as never)) as Res<N>;
  } catch (e) {
    const message = (e as Error)?.message ?? '';
    if (/NEEDS_AUTHENTICATION|Authentication Required/i.test(message)) {
      return { ok: false, error: 'Plainsight needs your permission to act as you on this page. Allow access in the prompt, then try again.', status: 401 };
    }
    return { ok: false, error: message || 'Request failed' };
  }
}

export function isFail(r: unknown): r is Fail {
  return !!r && typeof r === 'object' && (r as { ok?: unknown }).ok === false;
}
