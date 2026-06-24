import { createApp, watchEffect } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { registerLoadingDirective } from '@vben/common-ui/es/loading';
import { addCollection } from '@vben/icons';
import { preferences } from '@vben/preferences';
import { initStores, useAccessStore } from '@vben/stores';
import '@vben/styles';
import '@vben/styles/antd';

import { useTitle } from '@vueuse/core';

import { devNoAuth } from '#/api/bff';
import { $t, setupI18n } from '#/locales';

import { initComponentAdapter } from './adapter/component';
import { initSetupVbenForm } from './adapter/form';
import App from './app.vue';
import { setupGlobalComponent } from './components/global';
import iconsOffline from './icons-offline.json';
import { router } from './router';

// 部署后旧页面引用的分包哈希已被新构建覆盖(404)→ 动态 import 失败时,点菜单会静默无响应。
// 监听 Vite 预加载失败事件,自动刷新拉取最新页面恢复;10s 内只刷一次,避免死循环。
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('__preloadReloadAt') || 0);
  if (Date.now() - last > 10_000) {
    sessionStorage.setItem('__preloadReloadAt', String(Date.now()));
    window.location.reload();
  }
});

async function bootstrap(namespace: string) {
  // 离线注册常用图标集(lucide 等 ~77 个)：iconify 默认按需从远程 API 拉取且仅 sessionStorage 缓存,
  // 慢网/断网时图标空白、刷新即失效。离线注册后图标随 JS 包(content-hash、nginx 缓存 1 年)一次加载、永久本地命中。
  (iconsOffline as any[]).forEach((c) => addCollection(c));

  // 初始化组件适配器
  await initComponentAdapter();

  // 初始化表单组件
  await initSetupVbenForm();

  // // 设置弹窗的默认配置
  // setDefaultModalProps({
  //   fullscreenButton: false,
  // });
  // // 设置抽屉的默认配置
  // setDefaultDrawerProps({
  //   zIndex: 1020,
  // });

  const app = createApp(App);

  // 全局组件（a-button / ghost-button）
  setupGlobalComponent(app);

  // 注册v-loading指令
  registerLoadingDirective(app, {
    loading: 'loading', // 在这里可以自定义指令名称，也可以明确提供false表示不注册这个指令
    spinning: 'spinning',
  });

  // 国际化 i18n 配置
  await setupI18n(app);

  // 配置 pinia-tore
  await initStores(app, { namespace });

  // 身份接入
  const accessStore = useAccessStore();
  if (devNoAuth) {
    // 开发态免登录：占位 token，BFF admin 兜底。
    // 若 DevUserSwitcher 写了模拟身份(未签名 JWT)，优先用它。
    const impersonate = localStorage.getItem('hr-dev-impersonate');
    accessStore.setAccessToken(impersonate || 'dev-no-auth');
  }
  // 真实模式:token 由登录表单 loginApi 写入 accessStore。

  // 安装权限指令
  registerAccessDirective(app);

  // 初始化 tippy
  const { initTippy } = await import('@vben/common-ui/es/tippy');
  initTippy(app);

  // 配置路由及路由守卫
  app.use(router);

  // 配置Motion插件
  const { MotionPlugin } = await import('@vben/plugins/motion');
  app.use(MotionPlugin);

  // 动态更新标题
  watchEffect(() => {
    if (preferences.app.dynamicTitle) {
      const routeTitle = router.currentRoute.value.meta?.title;
      const pageTitle =
        (routeTitle ? `${$t(routeTitle)} - ` : '') + preferences.app.name;
      useTitle(pageTitle);
    }
  });

  app.mount('#app');
}

export { bootstrap };
