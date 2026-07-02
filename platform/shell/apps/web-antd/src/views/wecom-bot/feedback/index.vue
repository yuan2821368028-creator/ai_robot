<script setup lang="ts">
import type { VxeGridProps } from '#/adapter/vxe-table';

import { computed, reactive } from 'vue';

import { Page } from '@vben/common-ui';

import { Image, message, Modal, Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { getFeedbackImage, listFeedback, type FeedbackImageItem } from '#/api/wecom-bot';

const TYPE_META: Record<string, { color: string; text: string }> = {
  bug: { color: 'red', text: 'Bug' },
  suggestion: { color: 'blue', text: '建议' },
};

function formatTime(value?: string) {
  if (!value) return '';
  return new Date(value).toLocaleString();
}

const preview = reactive({
  open: false,
  images: [] as FeedbackImageItem[],
  src: '',
  title: '反馈截图',
});

function fallback(value?: null | string, fallbackValue = '-') {
  return value?.trim() || fallbackValue;
}

async function openScreenshot(row: { id: string; imageUrl?: null | string }) {
  try {
    const image = await getFeedbackImage(row.id);
    const images = image?.images?.length
      ? image.images
      : [{ previewDataUrl: image?.imagePreviewDataUrl, url: image?.imageUrl || row.imageUrl }];
    const visibleImages = images.filter((item) => item.previewDataUrl || item.url);
    if (!visibleImages.length) {
      message.warning('这条反馈没有可打开的截图');
      return;
    }
    preview.images = visibleImages;
    preview.src = visibleImages[0]?.previewDataUrl || visibleImages[0]?.url || '';
    preview.title = visibleImages.length > 1 ? `反馈截图（${visibleImages.length} 张）` : '反馈截图';
    preview.open = true;
  } catch (error) {
    message.error((error as Error).message || '截图打开失败');
  }
}

const gridOptions: VxeGridProps = {
  columns: [
    { type: 'seq', width: 50, title: '#' },
    { field: 'createdAt', title: '提交时间', width: 180, formatter: ({ cellValue }) => formatTime(cellValue) },
    { field: 'type', title: '类型', width: 90, slots: { default: 'type' } },
    { field: 'groupName', title: '群', minWidth: 140, slots: { default: 'group' }, showOverflow: true },
    { field: 'reporterName', title: '提交人', minWidth: 120, slots: { default: 'reporter' }, showOverflow: true },
    { field: 'rawContent', title: '原话', minWidth: 260, showOverflow: true },
    { field: 'hasImage', title: '图片', width: 80, slots: { default: 'hasImage' } },
    { field: 'imageUrl', title: '截图', width: 110, slots: { default: 'screenshot' } },
    { field: 'imageSummary', title: '图片摘要', minWidth: 320, slots: { default: 'imageSummary' }, showOverflow: true },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: async () => {
        const arr = await listFeedback({ limit: 200 });
        return { items: arr ?? [], total: arr?.length ?? 0 };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'wb-feedback',
};

const previewImages = computed(() => preview.images);

const [BasicTable, tableApi] = useVbenVxeGrid({ gridOptions });
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <a-button @click="tableApi.reload()">刷新</a-button>
    </PageActions>
    <BasicTable table-title="反馈记录">
      <template #type="{ row }">
        <Tag :color="TYPE_META[row.type]?.color">
          {{ TYPE_META[row.type]?.text ?? row.type }}
        </Tag>
      </template>
      <template #group="{ row }">
        {{ fallback(row.groupName, row.groupId || '-') }}
      </template>
      <template #reporter="{ row }">
        {{ fallback(row.reporterName, row.reporterId || '未知用户') }}
      </template>
      <template #hasImage="{ row }">
        <Tag :color="row.hasImage ? 'green' : 'default'">
          {{ row.hasImage ? (row.images?.length > 1 ? `${row.images.length} 图` : '有图') : '无图' }}
        </Tag>
      </template>
      <template #screenshot="{ row }">
        <a-button v-if="row.hasImage" size="small" type="link" @click="openScreenshot(row)">
          {{ row.images?.length > 1 ? `查看 ${row.images.length} 张` : '查看截图' }}
        </a-button>
        <span v-else>-</span>
      </template>
      <template #imageSummary="{ row }">
        {{ fallback(row.imageSummary) }}
      </template>
    </BasicTable>
    <Modal v-model:open="preview.open" :footer="null" :title="preview.title" width="80vw">
      <div class="feedback-image-list">
        <figure v-for="(image, index) in previewImages" :key="index" class="feedback-image-item">
          <Image
            :src="image.previewDataUrl || image.url || ''"
            :preview="false"
            style="max-height: 72vh; width: 100%; object-fit: contain"
          />
          <figcaption v-if="image.summary">图片 {{ index + 1 }}：{{ image.summary }}</figcaption>
        </figure>
      </div>
    </Modal>
  </Page>
</template>


<style scoped>
.feedback-image-list {
  display: grid;
  gap: 16px;
}

.feedback-image-item {
  margin: 0;
}

.feedback-image-item figcaption {
  color: #666;
  font-size: 13px;
  line-height: 1.6;
  margin-top: 8px;
  white-space: pre-wrap;
}
</style>
