// Attachment upload for the demo seeder (§15 page 15). @forge/api request bodies are string | ArrayBuffer |
// URLSearchParams (no FormData), so the multipart body is built by hand (VERIFY-LOG V-115).

import { route } from '@forge/api';
import type { Requester } from '../platform/ports';
import { send } from './http';

export interface UploadFile {
  name: string;
  bytes: Uint8Array;
  mediaType: string;
}

export function multipart(files: readonly UploadFile[], boundary = `plainsight${Math.random().toString(36).slice(2)}`): { body: ArrayBuffer; contentType: string } {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  for (const f of files) {
    const safe = f.name.replace(/["\r\n\\]/g, '_');
    parts.push(enc.encode(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${safe}"\r\nContent-Type: ${f.mediaType}\r\n\r\n`), f.bytes, enc.encode('\r\n'));
  }
  parts.push(enc.encode(`--${boundary}--\r\n`));
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return { body: out.buffer, contentType: `multipart/form-data; boundary=${boundary}` };
}

/** Add (or replace by name) attachments on a page. Returns the attachment ids. */
export async function uploadAttachments(req: Requester, pageId: string, files: readonly UploadFile[]): Promise<string[]> {
  const { body, contentType } = multipart(files);
  const res = await send(req, route`/wiki/rest/api/content/${pageId}/child/attachment`, {
    method: 'PUT',
    headers: { 'X-Atlassian-Token': 'no-check', 'Content-Type': contentType },
    body,
  });
  const json = (await res.json()) as { results?: { id: string }[] };
  return (json.results ?? []).map((r) => String(r.id));
}
