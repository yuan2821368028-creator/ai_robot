<script setup lang="ts">
import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { message, Tag, Textarea, Timeline, TimelineItem } from 'ant-design-vue';

import { actTask, getInstance } from '#/api/approval';

import { MODE_TEXT, STATE_TAG, TASK_STATE_TAG } from './data';

const emit = defineEmits<{ reload: [] }>();

const detail = ref<any>(null);
const taskId = ref<null | string>(null);
const comment = ref('');
const acting = ref(false);

const canAct = computed(() => !!taskId.value && detail.value?.state === 'pending');

function timelineColor(status: string) {
  return (
    { approved: 'green', rejected: 'red', pending: 'gold', skipped: 'gray' }[status] ?? 'blue'
  );
}

async function load(id: string) {
  detail.value = await getInstance(id);
}

const [BasicDrawer, drawerApi] = useVbenDrawer({
  footer: false,
  async onOpenChange(isOpen) {
    if (!isOpen) {
      detail.value = null;
      comment.value = '';
      return;
    }
    const data = drawerApi.getData() as { instanceId: string; taskId?: null | string };
    taskId.value = data?.taskId ?? null;
    await load(data.instanceId);
  },
});

async function act(kind: 'approve' | 'reject') {
  if (!taskId.value) return;
  try {
    acting.value = true;
    await actTask(taskId.value, kind, comment.value || undefined);
    message.success(kind === 'approve' ? '已通过' : '已驳回');
    emit('reload');
    drawerApi.close();
  } finally {
    acting.value = false;
  }
}
</script>

<template>
  <BasicDrawer title="审批详情" class="w-[560px]">
    <div v-if="detail" class="space-y-4">
      <div class="rounded-md border border-border bg-card p-4">
        <div class="mb-2 flex items-center gap-2">
          <span class="text-base font-medium">{{ detail.title }}</span>
          <Tag :color="STATE_TAG[detail.state]?.color">
            {{ STATE_TAG[detail.state]?.text ?? detail.state }}
          </Tag>
        </div>
        <div class="text-muted-foreground grid grid-cols-2 gap-1 text-sm">
          <span>流程：{{ detail.flow }}</span>
          <span>发起人：{{ detail.initiatorName }}</span>
          <span v-if="detail.payload?.amount != null">金额：{{ detail.payload.amount }}</span>
          <span>发起时间：{{ detail.createTime }}</span>
        </div>
        <div v-if="detail.payload?.remark" class="text-muted-foreground mt-2 text-sm">
          说明：{{ detail.payload.remark }}
        </div>
      </div>

      <div>
        <div class="mb-3 text-sm font-medium">审批轨迹</div>
        <Timeline>
          <TimelineItem color="blue">
            <div class="text-sm">发起 · {{ detail.initiatorName }}</div>
            <div class="text-muted-foreground text-xs">{{ detail.createTime }}</div>
          </TimelineItem>
          <TimelineItem
            v-for="t in detail.tasks"
            :key="t.id"
            :color="timelineColor(t.status)"
          >
            <div class="flex items-center gap-2 text-sm">
              <span>{{ t.nodeName }}</span>
              <span class="text-muted-foreground">·</span>
              <span>{{ t.approverName ?? t.approverId }}</span>
              <Tag color="default">{{ MODE_TEXT[t.mode] ?? t.mode }}</Tag>
              <Tag :color="TASK_STATE_TAG[t.status]?.color">
                {{ TASK_STATE_TAG[t.status]?.text ?? t.status }}
              </Tag>
            </div>
            <div v-if="t.comment" class="text-muted-foreground mt-0.5 text-sm">
              意见：{{ t.comment }}
            </div>
            <div class="text-muted-foreground text-xs">{{ t.actedTime ?? t.createTime }}</div>
          </TimelineItem>
        </Timeline>
      </div>

      <div v-if="canAct" class="rounded-md border border-border p-3">
        <div class="mb-2 text-sm font-medium">我的审批</div>
        <Textarea v-model:value="comment" placeholder="审批意见（可选）" :rows="3" />
        <div class="mt-3 flex justify-end gap-2">
          <a-button danger :loading="acting" @click="act('reject')">驳回</a-button>
          <a-button type="primary" :loading="acting" @click="act('approve')">通过</a-button>
        </div>
      </div>
    </div>
  </BasicDrawer>
</template>
