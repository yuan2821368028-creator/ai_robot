import { defineComponent, h } from 'vue';

import { Button } from 'ant-design-vue';

/**
 * 表格操作列按钮专用：primary + ghost + small。
 * 透传 attrs（danger / disabled / @click / v-access:code 等）。
 */
export const GhostButton = defineComponent({
  name: 'GhostButton',
  setup(_props, { attrs, slots }) {
    return () =>
      h(Button, { ...attrs, type: 'primary', ghost: true, size: 'small' }, slots);
  },
});
