<script setup lang="ts">
import { onMounted, ref } from 'vue';

import { Page } from '@vben/common-ui';
import { preferences } from '@vben/preferences';

import {
  Avatar,
  Card,
  Descriptions,
  DescriptionsItem,
  Tag,
} from 'ant-design-vue';

import { bffGet } from '#/api/bff';

const me = ref<any>(null);
const permCount = ref(0);

onMounted(async () => {
  const [m, p] = await Promise.all([
    bffGet<any>('/me').catch(() => null),
    bffGet<{ permissions: string[] }>('/me/permissions').catch(() => ({
      permissions: [],
    })),
  ]);
  me.value = m;
  permCount.value = p.permissions?.length ?? 0;
});
</script>

<template>
  <Page>
    <Card title="个人中心">
      <div class="mb-5 flex items-center gap-4">
        <Avatar :size="64" :src="preferences.app.defaultAvatar" />
        <div>
          <div class="text-lg font-semibold">{{ me?.name ?? '—' }}</div>
          <div class="text-muted-foreground text-sm">
            {{ me?.email ?? '未设置邮箱' }}
          </div>
        </div>
      </div>

      <Descriptions :column="2" bordered size="small">
        <DescriptionsItem label="姓名">{{ me?.name ?? '—' }}</DescriptionsItem>
        <DescriptionsItem label="用户 ID">{{ me?.id ?? '—' }}</DescriptionsItem>
        <DescriptionsItem label="邮箱">{{ me?.email ?? '—' }}</DescriptionsItem>
        <DescriptionsItem label="部门">{{ me?.department ?? '—' }}</DescriptionsItem>
        <DescriptionsItem label="租户">
          {{ me?.tenantId ?? 'default' }}
        </DescriptionsItem>
        <DescriptionsItem label="权限数">{{ permCount }}</DescriptionsItem>
        <DescriptionsItem label="角色" :span="2">
          <Tag v-for="r in me?.roles ?? []" :key="r" color="blue">{{ r }}</Tag>
          <span v-if="!me?.roles?.length" class="text-muted-foreground">—</span>
        </DescriptionsItem>
      </Descriptions>

      <p class="text-muted-foreground mt-4 text-xs">
        账号密码与安全设置由统一身份（Logto）管理，请在身份中心修改。
      </p>
    </Card>
  </Page>
</template>
