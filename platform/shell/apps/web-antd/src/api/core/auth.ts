import { bffGet, bffPost, devNoAuth } from '#/api/bff';

export namespace AuthApi {
  export interface LoginParams {
    password?: string;
    username?: string;
  }
  export interface LoginResult {
    accessToken: string;
  }
  export interface RefreshTokenResult {
    data: string;
    status: number;
  }
}

/** 登录:开发态(devNoAuth)免登录直接给占位 token;否则 POST /api/auth/login。 */
export async function loginApi(
  data: AuthApi.LoginParams,
): Promise<AuthApi.LoginResult> {
  if (devNoAuth) return { accessToken: 'dev-no-auth' };
  return bffPost<AuthApi.LoginResult>('/auth/login', data);
}

export async function refreshTokenApi(): Promise<AuthApi.RefreshTokenResult> {
  return { data: '', status: 200 };
}

export async function logoutApi(): Promise<void> {
  // 本地认证:token 由 accessStore 清除,无需服务端调用。
}

/** 用户权限码 = 平台权限 key 列表(resource:action),用于按钮级 v-access 控制。 */
export async function getAccessCodesApi(): Promise<string[]> {
  const res = await bffGet<{ permissions: string[] }>('/me/permissions');
  return res.permissions;
}
