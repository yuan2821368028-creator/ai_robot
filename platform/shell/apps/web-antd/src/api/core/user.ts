import type { UserInfo } from '@vben/types';

import { bffGet } from '#/api/bff';

interface BffMe {
  id: string;
  name?: string;
  roles: string[];
  tenantId: string;
  serviceAccount: boolean;
}

/**
 * 获取用户信息：平台 BFF /api/me（人 / Agent / 脚本统一身份）。
 */
export async function getUserInfoApi(): Promise<UserInfo> {
  const me = await bffGet<BffMe>('/me');
  return {
    userId: me.id,
    username: me.name ?? me.id,
    realName: me.name ?? me.id,
    roles: me.roles,
    avatar: '',
    desc: `租户 ${me.tenantId}${me.serviceAccount ? ' · 服务账号' : ''}`,
    homePath: '/wecom-bot/groups',
    token: '',
  };
}
