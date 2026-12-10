export class ApiError extends Error { constructor(public status: number, m: string) { super(m); } }

export async function api<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as any) };
  if (init.body && !(init.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api${path}`, { ...init, headers, credentials: 'include' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Request failed');
  return data;
}

export interface Doc {
  id: string; name: string; version: number; is_current: boolean;
  status: 'queued' | 'processing' | 'ready' | 'failed'; error: string | null;
  size_bytes: number; page_count: number | null; created_at: string;
}
export interface Citation {
  n: number; chunkId: string; documentId: string; documentName: string;
  version: number; page: number | null; quote: string;
}
export interface Msg { id: string; role: 'user' | 'assistant'; content: string; citations: Citation[]; refused?: boolean; droppedUnverified?: number }
