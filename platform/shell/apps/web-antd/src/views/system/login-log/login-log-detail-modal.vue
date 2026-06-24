<script setup lang="ts">
import { shallowRef } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Descriptions, DescriptionsItem, Tag } from 'ant-design-vue';

const current = shallowRef<any>(null);

const [BasicModal, modalApi] = useVbenModal({
  onOpenChange(isOpen: boolean) {
    if (!isOpen) return;
    current.value = modalApi.getData() ?? null;
  },
  onClosed() {
    current.value = null;
  },
});
</script>

<template>
  <BasicModal :footer="false" :fullscreen-button="false" class="w-[520px]" title="登录日志详情">
    <Descriptions v-if="current" size="small" bordered :column="1">
      <DescriptionsItem label="日志编号" :label-style="{ minWidth: '100px' }">
        {{ current.id }}
      </DescriptionsItem>
      <DescriptionsItem label="登录结果">
        <Tag :color="current.result === 'Success' ? 'green' : 'red'">
          {{ current.result === 'Success' ? '成功' : '失败' }}
        </Tag>
      </DescriptionsItem>
      <DescriptionsItem label="用户 ID">{{ current.userId }}</DescriptionsItem>
      <DescriptionsItem label="事件类型">{{ current.event }}</DescriptionsItem>
      <DescriptionsItem label="IP 地址">{{ current.ip }}</DescriptionsItem>
      <DescriptionsItem label="User-Agent">{{ current.userAgent }}</DescriptionsItem>
      <DescriptionsItem label="登录时间">{{ current.time }}</DescriptionsItem>
    </Descriptions>
  </BasicModal>
</template>
