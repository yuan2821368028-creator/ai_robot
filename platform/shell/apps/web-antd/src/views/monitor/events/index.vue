<script setup lang="ts">
import { onMounted, ref } from 'vue';

import { Page } from '@vben/common-ui';

import {
  Badge,
  Button,
  Card,
  Col,
  Empty,
  List,
  ListItem,
  Row,
  Statistic,
} from 'ant-design-vue';

import { bffGet } from '#/api/bff';

interface EventStatus {
  delivered: number;
  natsConnected: boolean;
  pending: number;
  received: any[];
}

const data = ref<EventStatus>();
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    data.value = await bffGet<EventStatus>('/events/status');
  } catch {
    data.value = undefined;
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <Page>
    <div class="mb-3 flex items-center justify-between">
      <span class="text-base font-semibold">事件总线 / Outbox</span>
      <Button :loading="loading" @click="load">刷新</Button>
    </div>

    <Row :gutter="12" class="mb-3">
      <Col :span="8">
        <Card>
          <div class="mb-1 text-sm text-muted-foreground">NATS 连接</div>
          <Badge
            :status="data?.natsConnected ? 'success' : 'error'"
            :text="data?.natsConnected ? '已连接' : '未连接'"
          />
        </Card>
      </Col>
      <Col :span="8">
        <Card><Statistic title="Outbox 待发" :value="data?.pending ?? 0" /></Card>
      </Col>
      <Col :span="8">
        <Card><Statistic title="Outbox 已投递" :value="data?.delivered ?? 0" /></Card>
      </Col>
    </Row>

    <Card title="最近收到的事件" size="small">
      <List :data-source="data?.received ?? []" size="small">
        <template #renderItem="{ item }">
          <ListItem>
            <div class="flex w-full items-center justify-between gap-2">
              <span class="truncate font-mono text-sm">
                {{ item.subject ?? item.type ?? '事件' }}
              </span>
              <span class="text-muted-foreground shrink-0 text-xs">
                {{ item.ts ?? item.time ?? '' }}
              </span>
            </div>
          </ListItem>
        </template>
      </List>
      <Empty
        v-if="!data?.received?.length"
        :image="Empty.PRESENTED_IMAGE_SIMPLE"
        description="暂无收到的事件"
      />
    </Card>
  </Page>
</template>
