<script setup lang="ts">
import { shallowRef } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { Descriptions, DescriptionsItem, Tag } from 'ant-design-vue';

const KIND: Record<string, string> = {
  user: '用户',
  'service-account': '服务账号',
};

const current = shallowRef<any>(null);

const [BasicDrawer, drawerApi] = useVbenDrawer({
  onOpenChange: handleOpenChange,
  onClosed() {
    current.value = null;
  },
});

function handleOpenChange(open: boolean) {
  if (!open) return;
  current.value = drawerApi.getData()?.record ?? null;
}
</script>

<template>
  <BasicDrawer :footer="false" class="w-[600px]" title="查看日志">
    <Descriptions v-if="current" size="small" bordered :column="1">
      <DescriptionsItem label="日志编号" :label-style="{ minWidth: '110px' }">
        {{ current.id }}
      </DescriptionsItem>
      <DescriptionsItem label="操作结果">
        <Tag :color="current.status >= 400 ? 'red' : 'green'">
          {{ current.status >= 400 ? '失败' : '成功' }} · {{ current.status }}
        </Tag>
      </DescriptionsItem>
      <DescriptionsItem label="操作人">
        {{ current.actor }}（{{ KIND[current.actorKind] ?? current.actorKind }}）
      </DescriptionsItem>
      <DescriptionsItem label="租户">{{ current.tenantId }}</DescriptionsItem>
      <DescriptionsItem label="请求">
        <Tag color="orange">{{ current.method }}</Tag> {{ current.path }}
      </DescriptionsItem>
      <DescriptionsItem label="动作">{{ current.action }}</DescriptionsItem>
      <DescriptionsItem label="操作时间">{{ current.ts }}</DescriptionsItem>
    </Descriptions>
  </BasicDrawer>
</template>
