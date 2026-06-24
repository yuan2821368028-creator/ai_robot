<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';

import { Page } from '@vben/common-ui';

import {
  Button,
  Card,
  Col,
  Descriptions,
  DescriptionsItem,
  Row,
  Table,
} from 'ant-design-vue';

import { getCacheInfo, type CacheInfo } from '#/api/admin';

const data = ref<CacheInfo>();
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    data.value = await getCacheInfo();
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const info = computed(() => data.value?.info ?? {});
const hitRate = computed(() => {
  const h = Number(info.value.keyspace_hits ?? 0);
  const m = Number(info.value.keyspace_misses ?? 0);
  return h + m === 0 ? '—' : `${((h / (h + m)) * 100).toFixed(1)}%`;
});

const stats = computed(() => [
  { label: 'Redis 版本', value: info.value.redis_version ?? '—' },
  { label: '运行模式', value: info.value.redis_mode === 'cluster' ? '集群' : '单机' },
  { label: '端口', value: info.value.tcp_port ?? '—' },
  { label: '客户端连接数', value: info.value.connected_clients ?? '—' },
  { label: '运行天数', value: info.value.uptime_in_days ?? '—' },
  { label: '已用内存', value: info.value.used_memory_human ?? '—' },
  { label: '内存峰值', value: info.value.used_memory_peak_human ?? '—' },
  { label: 'Key 总数', value: String(data.value?.dbSize ?? '—') },
  { label: '命中率', value: hitRate.value },
  { label: '历史命令数', value: info.value.total_commands_processed ?? '—' },
]);

const cmdColumns = [
  { dataIndex: 'name', title: '命令' },
  { dataIndex: 'value', title: '调用次数', width: 160, align: 'right' as const },
];
</script>

<template>
  <Page>
    <Row :gutter="[12, 12]">
      <Col
        v-for="s in stats"
        :key="s.label"
        :xs="12"
        :sm="8"
        :md="6"
        :lg="6"
        :xl="4"
      >
        <Card size="small" :loading="loading">
          <div class="text-muted-foreground text-xs">{{ s.label }}</div>
          <div class="mt-1 truncate text-xl font-semibold">{{ s.value }}</div>
        </Card>
      </Col>
    </Row>

    <Row :gutter="[12, 12]" class="mt-3">
      <Col :xs="24" :lg="12">
        <Card size="small" title="基本信息" :loading="loading">
          <Descriptions :column="1" size="small" bordered>
            <DescriptionsItem label="架构 / 角色">
              {{ info.role ?? '—' }} · {{ info.os ?? '—' }}
            </DescriptionsItem>
            <DescriptionsItem label="AOF / RDB">
              AOF {{ info.aof_enabled === '1' ? '开启' : '关闭' }} ·
              RDB 最近保存 {{ info.rdb_last_save_time ?? '—' }}
            </DescriptionsItem>
            <DescriptionsItem label="内存碎片率">
              {{ info.mem_fragmentation_ratio ?? '—' }}
            </DescriptionsItem>
            <DescriptionsItem label="网络入/出">
              {{ info.total_net_input_bytes ?? '—' }} /
              {{ info.total_net_output_bytes ?? '—' }} bytes
            </DescriptionsItem>
            <DescriptionsItem label="keyspace 命中/未命中">
              {{ info.keyspace_hits ?? 0 }} / {{ info.keyspace_misses ?? 0 }}
            </DescriptionsItem>
          </Descriptions>
        </Card>
      </Col>
      <Col :xs="24" :lg="12">
        <Card size="small" :loading="loading">
          <template #title>
            <div class="flex items-center justify-between">
              <span>命令统计(按调用次数)</span>
              <Button size="small" @click="load">刷新</Button>
            </div>
          </template>
          <Table
            :columns="cmdColumns"
            :data-source="data?.commandStats ?? []"
            :pagination="{ pageSize: 8, size: 'small' }"
            :scroll="{ y: 280 }"
            row-key="name"
            size="small"
          />
        </Card>
      </Col>
    </Row>
  </Page>
</template>
