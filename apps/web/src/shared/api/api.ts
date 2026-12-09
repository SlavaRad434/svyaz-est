import axios from 'axios';

export const api = {
  mode: (import.meta.env.VITE_API_MODE ?? 'demo') === 'http' ? ('http' as const) : ('demo' as const),
  url: (import.meta.env.VITE_API_URL ?? 'http://localhost:3001') as string,

  instance: axios.create({
    baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:3001',
    withCredentials: true, // куки сессий ходят вместе с запросами
  }),

  async get<T>(path: string, signal?: AbortSignal): Promise<T> {
    const res = await this.instance.get<T>(path, { signal });
    return res.data;
  },

  async post<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const res = await this.instance.post<T>(path, body, { signal });
    return res.data;
  },

  async postWithHeaders<T>(
    path: string,
    body: unknown,
    headers: Record<string, string>,
  ): Promise<T> {
    const res = await this.instance.post<T>(path, body, { headers });
    return res.data;
  },
};
