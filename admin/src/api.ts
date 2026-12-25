export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers || {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = body as { error?: string; detail?: string };
    throw new Error(error.error || error.detail || `${response.status} ${path}`);
  }
  return body as T;
}

export function scopePayload(namespace: string, generation: number | null) {
  const scope: { namespace: string; generation?: number } = { namespace };
  if (generation != null) scope.generation = Number(generation);
  return scope;
}
