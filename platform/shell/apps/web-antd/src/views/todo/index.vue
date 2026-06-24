<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';

import {
  Badge,
  Button,
  Card,
  Empty,
  List,
  ListItem,
  message,
  Spin,
  TabPane,
  Tabs,
  Tag,
} from 'ant-design-vue';

import { bffGet } from '#/api/bff';
import { requestClient } from '#/api/request';

import { getAvailableTodoSources, type TodoItem, type TodoSource } from './sources';

const router = useRouter();
const availableSources = ref<TodoSource[]>([]);
const groups = ref<Record<string, TodoItem[]>>({});
const loading = ref(true);
const acting = ref<string>('');

async function loadAll() {
  loading.value = true;
  const me = await bffGet<any>('/me').catch(() => null);
  const meId = me?.id ?? me?.sub ?? '';
  const sources = await getAvailableTodoSources();
  availableSources.value = sources;
  const results = await Promise.all(
    sources.map((s) => s.load(meId).catch(() => [] as TodoItem[])),
  );
  const g: Record<string, TodoItem[]> = {};
  sources.forEach((s, i) => {
    g[s.key] = results[i] ?? [];
  });
  groups.value = g;
  loading.value = false;
}

const total = computed(() =>
  Object.values(groups.value).reduce((n, a) => n + a.length, 0),
);

async function act(item: TodoItem, kind: 'approve' | 'reject') {
  acting.value = item.id;
  try {
    await requestClient.post(`/approvals/${item.approvalId}/${kind}`, {});
    message.success(kind === 'approve' ? '已通过' : '已驳回');
    await loadAll();
  } finally {
    acting.value = '';
  }
}

function open(item: TodoItem) {
  if (item.link) router.push(item.link);
}

onMounted(loadAll);
</script>

<template>
  <Page>
    <Card size="small">
      <template #title>
        我的待办
        <Tag v-if="total > 0" color="red" class="ml-2">{{ total }}</Tag>
      </template>
      <template #extra>
        <Button size="small" :loading="loading" @click="loadAll">刷新</Button>
      </template>

      <Spin :spinning="loading">
        <Empty
          v-if="!loading && total === 0"
          :image="Empty.PRESENTED_IMAGE_SIMPLE"
          description="当前没有待办事项"
        />

        <Tabs v-else>
          <TabPane
            v-for="s in availableSources"
            :key="s.key"
            :disabled="(groups[s.key]?.length ?? 0) === 0"
          >
            <template #tab>
              {{ s.label }}
              <Badge
                v-if="(groups[s.key]?.length ?? 0) > 0"
                :count="groups[s.key]?.length"
                :number-style="{ backgroundColor: '#f5222d' }"
                class="ml-1"
              />
            </template>

            <List :data-source="groups[s.key] ?? []" size="small">
              <template #renderItem="{ item }">
                <ListItem
                  :class="{ 'cursor-pointer': !!item.link }"
                  @click="!item.approvalId && open(item)"
                >
                  <div class="flex w-full items-center justify-between gap-3">
                    <div class="min-w-0">
                      <div class="truncate font-medium">{{ item.title }}</div>
                      <div class="text-muted-foreground truncate text-xs">
                        {{ item.subtitle }}<span v-if="item.time"> · {{ item.time }}</span>
                      </div>
                    </div>
                    <div class="shrink-0">
                      <template v-if="item.approvalId">
                        <Button
                          type="primary"
                          size="small"
                          :loading="acting === item.id"
                          @click.stop="act(item, 'approve')"
                        >
                          通过
                        </Button>
                        <Button
                          danger
                          size="small"
                          class="ml-2"
                          :loading="acting === item.id"
                          @click.stop="act(item, 'reject')"
                        >
                          驳回
                        </Button>
                      </template>
                      <Button v-else-if="item.link" size="small" @click.stop="open(item)">
                        去处理
                      </Button>
                    </div>
                  </div>
                </ListItem>
              </template>
            </List>
          </TabPane>
        </Tabs>
      </Spin>
    </Card>
  </Page>
</template>
