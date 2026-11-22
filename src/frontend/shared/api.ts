// Typed resolver calls (contract.ts). The UI calls only these names.
import { invoke } from '@forge/bridge';
import type { Fail, Req, Res, ResolverName } from '../../forge/resolvers/contract';

export async function call<N extends ResolverName>(name: N, payload: Req<N>): Promise<Res<N>> {
  try {
    return (await invoke(name, payload as never)) as Res<N>;
  } catch (e) {
    return { ok: false, error: (e as Error).message ?? 'Request failed' };
  }
}

export function isFail(r: unknown): r is Fail {
  return !!r && typeof r === 'object' && (r as { ok?: unknown }).ok === false;
}
