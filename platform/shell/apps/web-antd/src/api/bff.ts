import { useAccessStore } from '@vben/stores';

/**
 * 平台 BFF 直连客户端（原生 fetch，返回裸 JSON）。
 * 绕过 Vben 默认的 {code,data} 响应信封——平台 BFF 返回裸结构。
 */
const API = import.meta.env.VITE_GLOB_API_URL ?? '/api';

/** 开发态免登录：未显式要求登录(VITE_AUTH_REQUIRED!=='true')时跳过，BFF 用 admin 兜底。 */
export const devNoAuth = import.meta.env.VITE_AUTH_REQUIRED !== 'true';

export async function bffGet<T>(path: string): Promise<T> {
  const token = useAccessStore().accessToken;
  const res = await fetch(`${API}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`GET ${path} -> ${res.status}`);
  const json = await res.json();
  // BFF 统一信封 {code,data}；兼容裸结构
  return (json && typeof json === 'object' && 'code' in json ? json.data : json) as T;
}

export async function bffPost<T>(path: string, body?: unknown): Promise<T> {
  const token = useAccessStore().accessToken;
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST ${path} -> ${res.status}`);
  const json = await res.json();
  return (json && typeof json === 'object' && 'code' in json ? json.data : json) as T;
}

export async function bffPut<T>(path: string, body?: unknown): Promise<T> {
  const token = useAccessStore().accessToken;
  const res = await fetch(`${API}${path}`, {
    method: 'PUT',
    headers: {
      'content-type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`PUT ${path} -> ${res.status}`);
  const json = await res.json();
  return (json && typeof json === 'object' && 'code' in json ? json.data : json) as T;
}

export async function bffDelete<T>(path: string): Promise<T> {
  const token = useAccessStore().accessToken;
  const res = await fetch(`${API}${path}`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`DELETE ${path} -> ${res.status}`);
  const json = await res.json();
  return (json && typeof json === 'object' && 'code' in json ? json.data : json) as T;
}
