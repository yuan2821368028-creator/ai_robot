<script setup lang="ts">
/**
 * 通用文件上传按钮。选文件 → 直传 SeaweedFS → 回调 fileId。
 * 业务侧拿到 fileId 自己存（如文档记录的 fileId 字段），下载时用 openFile(id)。
 *
 *   <FileUpload @uploaded="(f) => form.fileId = f.id" />
 *   <FileUpload accept=".pdf,.dwg" text="上传图纸" />
 */
import { ref } from 'vue';

import { Button, message, Progress } from 'ant-design-vue';

import { uploadFile, type UploadedFile } from '#/api/file';

withDefaults(
  defineProps<{
    text?: string;
    accept?: string;
    /** 上传按钮类型 */
    type?: 'default' | 'primary';
  }>(),
  { text: '上传文件', accept: '', type: 'default' },
);

const emit = defineEmits<{ (e: 'uploaded', file: UploadedFile): void }>();

const input = ref<HTMLInputElement>();
const uploading = ref(false);
const percent = ref(0);

async function onPick(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  uploading.value = true;
  percent.value = 0;
  try {
    const result = await uploadFile(file, (p) => (percent.value = p));
    message.success(`已上传 ${file.name}`);
    emit('uploaded', result);
  } catch (err) {
    message.error((err as Error)?.message ?? '上传失败');
  } finally {
    uploading.value = false;
    if (input.value) input.value.value = '';
  }
}
</script>

<template>
  <span class="inline-flex items-center gap-2">
    <input
      ref="input"
      type="file"
      class="hidden"
      :accept="accept || undefined"
      @change="onPick"
    />
    <Button :type="type" :loading="uploading" @click="input?.click()">
      {{ text }}
    </Button>
    <Progress
      v-if="uploading && percent > 0"
      :percent="percent"
      :show-info="false"
      size="small"
      style="width: 80px"
    />
  </span>
</template>
