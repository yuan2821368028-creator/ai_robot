<script setup lang="ts">
import type { Position, Role, User } from '#/api/admin';

import { computed, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Checkbox, message, Select, Spin } from 'ant-design-vue';

import {
  getPositions,
  getRoles,
  getUserPositions,
  getUserRoles,
  setUserPositions,
  setUserRoles,
} from '#/api/admin';

const CheckboxGroup = Checkbox.Group;

const emit = defineEmits<{ reload: [] }>();

const target = ref<null | User>(null);
const allRoles = ref<Role[]>([]);
const selectedRoles = ref<string[]>([]);
const allPositions = ref<Position[]>([]);
const selectedPositions = ref<string[]>([]);
const loading = ref(false);

const title = computed(() => `分配角色 / 岗位 · ${target.value?.name ?? ''}`);
const roleOptions = computed(() =>
  allRoles.value.map((r) => ({
    label: `${r.name}（${r.dataScopeLabel}）`,
    value: r.key,
  })),
);
const positionOptions = computed(() =>
  allPositions.value
    .filter((p) => p.status !== 'disabled')
    .map((p) => ({ label: p.name, value: p.id })),
);

const [BasicModal, modalApi] = useVbenModal({
  onClosed: handleClosed,
  onConfirm: handleConfirm,
  async onOpenChange(isOpen) {
    if (!isOpen) return;
    const data = modalApi.getData() as { record?: User };
    target.value = data?.record ?? null;
    loading.value = true;
    try {
      const lid = target.value?.logto_id;
      const [roles, positions, curRoles, curPos] = await Promise.all([
        getRoles(),
        getPositions(),
        lid ? getUserRoles(lid) : Promise.resolve([] as string[]),
        lid ? getUserPositions(lid) : Promise.resolve([] as string[]),
      ]);
      allRoles.value = roles;
      allPositions.value = positions;
      selectedRoles.value = curRoles;
      selectedPositions.value = curPos;
    } finally {
      loading.value = false;
    }
  },
});

async function handleConfirm() {
  if (!target.value?.logto_id) {
    message.warning('该用户尚未关联登录账号，无法分配（需先同步 Logto）');
    return;
  }
  try {
    modalApi.lock(true);
    await Promise.all([
      setUserRoles(target.value.logto_id, selectedRoles.value),
      setUserPositions(target.value.logto_id, selectedPositions.value),
    ]);
    message.success('角色与岗位已更新');
    emit('reload');
    modalApi.close();
  } finally {
    modalApi.lock(false);
  }
}

function handleClosed() {
  target.value = null;
  selectedRoles.value = [];
  selectedPositions.value = [];
}
</script>

<template>
  <BasicModal :title="title" class="w-[520px]">
    <Spin :spinning="loading">
      <div class="mb-4">
        <p class="text-muted-foreground mb-2 text-sm">
          角色（决定能进哪些功能，数据范围随角色生效）
        </p>
        <CheckboxGroup
          v-model:value="selectedRoles"
          :options="roleOptions"
          class="flex flex-col gap-2"
        />
      </div>
      <div>
        <p class="text-muted-foreground mb-2 text-sm">
          岗位（决定干什么活，可多选；如机械工程师 → BOM 里有机械专业编辑权）
        </p>
        <Select
          v-model:value="selectedPositions"
          :options="positionOptions"
          mode="multiple"
          placeholder="选择岗位，可空"
          allow-clear
          option-filter-prop="label"
          class="w-full"
        />
      </div>
    </Spin>
  </BasicModal>
</template>
