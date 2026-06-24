<script setup lang="ts">
import { shallowRef } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Descriptions, DescriptionsItem, Tag } from 'ant-design-vue';

const TYPE: Record<string, { color: string; text: string }> = {
  SPA: { color: 'blue', text: '单页应用' },
  Native: { color: 'cyan', text: '原生应用' },
  Traditional: { color: 'geekblue', text: '传统 Web' },
  MachineToMachine: { color: 'purple', text: '机器对机器(M2M)' },
};

const current = shallowRef<any>(null);

const [BasicModal, modalApi] = useVbenModal({
  onOpenChange(open: boolean) {
    if (!open) return;
    current.value = modalApi.getData()?.record ?? null;
  },
  onClosed() {
    current.value = null;
  },
});
</script>

<template>
  <BasicModal :footer="false" title="客户端详情">
    <Descriptions v-if="current" :column="1" bordered size="small">
      <DescriptionsItem label="客户端名称" :label-style="{ minWidth: '110px' }">
        {{ current.name }}
      </DescriptionsItem>
      <DescriptionsItem label="客户端 ID">
        <code class="text-xs">{{ current.id }}</code>
      </DescriptionsItem>
      <DescriptionsItem label="类型">
        <Tag :color="TYPE[current.type]?.color">
          {{ TYPE[current.type]?.text ?? current.type }}
        </Tag>
      </DescriptionsItem>
      <DescriptionsItem label="第三方应用">
        <Tag :color="current.isThirdParty ? 'orange' : 'default'">
          {{ current.isThirdParty ? '是' : '否' }}
        </Tag>
      </DescriptionsItem>
      <DescriptionsItem label="描述">
        {{ current.description || '—' }}
      </DescriptionsItem>
      <DescriptionsItem label="回调地址">
        <template v-if="current.redirectUris?.length">
          <div
            v-for="uri in current.redirectUris"
            :key="uri"
            class="font-mono text-xs"
          >
            {{ uri }}
          </div>
        </template>
        <span v-else>—</span>
      </DescriptionsItem>
    </Descriptions>
  </BasicModal>
</template>
