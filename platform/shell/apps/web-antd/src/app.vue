<script lang="ts" setup>
import { computed } from 'vue';

import { useAntdDesignTokens } from '@vben/hooks';
import { preferences, usePreferences } from '@vben/preferences';

import { App, ConfigProvider, theme } from 'ant-design-vue';

import { antdLocale } from '#/locales';

defineOptions({ name: 'App' });

const { isDark } = usePreferences();
const { tokens } = useAntdDesignTokens();

// 浮层(Select/DatePicker/TreeSelect 下拉)容器选择:
// - 触发节点在弹窗/抽屉内 → 挂到其内容容器(处于 transform 上下文内，坐标正确，不裁切)。
// - 否则 → 挂到 document.body。
// 不能挂到 node.parentNode：表格单元格/表单项常有 overflow，会把下拉裁成一行。
function getPopupContainer(node?: HTMLElement) {
  return (
    (node?.closest(
      '.ant-modal-content, .ant-drawer-body',
    ) as HTMLElement) ?? document.body
  );
}

const tokenTheme = computed(() => {
  const algorithm = isDark.value
    ? [theme.darkAlgorithm]
    : [theme.defaultAlgorithm];

  // antd 紧凑模式算法
  if (preferences.app.compact) {
    algorithm.push(theme.compactAlgorithm);
  }

  return {
    algorithm,
    token: tokens,
  };
});
</script>

<template>
  <ConfigProvider
    :locale="antdLocale"
    :theme="tokenTheme"
    :get-popup-container="getPopupContainer"
  >
    <App>
      <RouterView />
    </App>
  </ConfigProvider>
</template>
