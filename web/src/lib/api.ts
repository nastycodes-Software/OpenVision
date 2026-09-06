import type { Asset, Content, Selection, Shop } from '@/scene/types';
import { host } from './host';
import { t } from './i18n';

export interface SceneSummary { id: number; title: string; preview: string }
export interface SavedScene extends SceneSummary { content: Content; assets: Asset[]; shop: Shop | null }
export interface NewProduct { name: string; publish: boolean; image: string; selection?: Selection }

export async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const url = new URL(host.rest);
  // Without readable permalinks the route itself is a query parameter.
  const plain = url.searchParams.get('rest_route');
  if (plain !== null) url.searchParams.set('rest_route', plain.replace(/\/$/, '') + path);
  else url.pathname = url.pathname.replace(/\/$/, '') + path;
  const file = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(url, { method, headers: { 'X-WP-Nonce': host.nonce, ...(!file && { 'Content-Type': 'application/json' }) }, body: body === undefined || file ? body : JSON.stringify(body) });
  } catch {
    throw new Error(t('The server did not answer. Check your connection.'));
  }
  const answer = await response.json().catch(() => null) as T & { message?: string } | null;
  if (response.status === 413) throw new Error(t('This file is larger than the server allows.'));
  if (!response.ok || answer === null) throw new Error(answer?.message || t('Something went wrong.'));
  return answer;
}

export function upload(file: File): Promise<Asset> {
  if (file.size > host.maxUpload) return Promise.reject(new Error(t('“{name}” is larger than the {n} MB your server allows.', { name: file.name, n: Math.floor(host.maxUpload / 1048576) })));
  const body = new FormData();
  body.set('file', file);
  return request<Asset>('POST', '/assets', body);
}

export const message = (error: unknown): string => error instanceof Error ? error.message : t('Something went wrong.');
