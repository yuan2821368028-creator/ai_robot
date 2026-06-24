import type { App } from 'vue';

import { Button as AButton } from 'ant-design-vue';

import { GhostButton } from './button';
import PageActions from './page-actions.vue';

/** 全局组件注册 */
export function setupGlobalComponent(app: App) {
  app.use(AButton);
  app.component('GhostButton', GhostButton);
  app.component('PageActions', PageActions);
}
