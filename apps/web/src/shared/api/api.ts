/**
 * Точка интеграции с сервером: режим работы и тонкий fetch-хелпер.
 * VITE_API_MODE=http переключает приложение с демо-адаптера на сервер
 * (ADR-001: тот же контракт DataGateway, другая реализация).
 */
export const api = {
  mode: (import.meta.env.VITE_API_MODE ?? 'demo') === 'http' ? ('http' as const) : ('demo' as const),
  url: (import.meta.env.VITE_API_URL ?? 'http://localhost:3001') as string,

  async get<T>(path: string, signal?: AbortSignal): Promise<T> {
    const res = await fetch(`${this.url}${path}`, {
      credentials: 'include',
      signal,
    });
    if (!res.ok) {
      throw new Error(`API ${res.status}: ${await safeMessage(res)}`);
    }
    return (await res.json()) as T;
  },

  async post<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const res = await fetch(`${this.url}${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    if (!res.ok) {
      throw new Error(`API ${res.status}: ${await safeMessage(res)}`);
    }
    return (await res.json()) as T;
  },
};

async function safeMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string };
    return data.message ?? res.statusText;
  } catch {
    return res.statusText;
  }
}
