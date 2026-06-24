<script setup lang="ts">
import type { Dayjs } from 'dayjs';

import { onMounted, ref } from 'vue';

import { Page } from '@vben/common-ui';

import {
  Button,
  Card,
  DatePicker,
  Descriptions,
  DescriptionsItem,
  Empty,
  message,
  Select,
  Spin,
} from 'ant-design-vue';

import { getReport, listGroups, type DailyReport } from '#/api/wecom-bot';

const groups = ref<{ label: string; value: string }[]>([]);
const groupId = ref<string>();
const date = ref<Dayjs>();
const loading = ref(false);
const report = ref<DailyReport | undefined>();
const loaded = ref(false);

onMounted(async () => {
  try {
    const list = await listGroups();
    groups.value = list.map((g) => ({ label: g.name ?? g.id, value: g.id }));
    if (list[0]) groupId.value = list[0].id;
  } catch {
    message.error('加载群列表失败');
  }
});

async function handleQuery() {
  if (!groupId.value) {
    message.warning('请选择群');
    return;
  }
  loading.value = true;
  loaded.value = false;
  try {
    const d = date.value ? date.value.format('YYYY-MM-DD') : undefined;
    report.value = await getReport(groupId.value, d);
  } catch (error) {
    message.error(String(error));
    report.value = undefined;
  } finally {
    loading.value = false;
    loaded.value = true;
  }
}
</script>

<template>
  <Page :auto-content-height="true">
    <Card class="mb-3">
      <div class="flex flex-wrap items-center gap-3">
        <Select
          v-model:value="groupId"
          :options="groups"
          placeholder="选择群"
          style="width: 240px"
          show-search
          option-filter-prop="label"
        />
        <DatePicker v-model:value="date" placeholder="选择日期(默认最新)" />
        <Button type="primary" :loading="loading" @click="handleQuery">查询日报</Button>
      </div>
    </Card>

    <Card title="日报">
      <Spin :spinning="loading">
        <template v-if="report && report.report">
          <Descriptions :column="2" size="small" bordered class="mb-4">
            <DescriptionsItem label="群">
              {{ report.groupId ?? groupId }}
            </DescriptionsItem>
            <DescriptionsItem label="日期">
              {{ report.day ?? '-' }}
            </DescriptionsItem>
          </Descriptions>
          <pre class="whitespace-pre-wrap text-sm leading-relaxed">{{
            report.report
          }}</pre>
        </template>
        <Empty v-else-if="report" description="该群当日暂无日报内容" />
        <Empty v-else-if="loaded" description="查询失败,请重试" />
        <Empty v-else description="选择群与日期后查询" />
      </Spin>
    </Card>
  </Page>
</template>
