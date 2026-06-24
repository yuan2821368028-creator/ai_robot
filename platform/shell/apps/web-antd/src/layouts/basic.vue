<script lang="ts" setup>
import type { MenuRecordRaw } from '@vben/types';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import DevUserSwitcher from '#/views/hr/_opt/DevUserSwitcher.vue';

import { AuthenticationLoginExpiredModal } from '@vben/common-ui';
import { useLayoutContentStyle, useWatermark } from '@vben/hooks';
import { IconifyIcon } from '@vben/icons';
import {
  Breadcrumb,
  LayoutContent,
  LayoutMenu,
  LockScreen,
  ThemeToggle,
  UserDropdown,
} from '@vben/layouts';
import { preferences, usePreferences } from '@vben/preferences';
import { useAccessStore, useUserStore } from '@vben/stores';
import { cloneDeep, mapTree } from '@vben/utils';

import { $t } from '#/locales';
import { useAuthStore } from '#/store';
import LoginForm from '#/views/_core/authentication/login.vue';

// 仅开发构建暴露用户切换器（生产构建该浮层不渲染）
const isDevBuild = import.meta.env.DEV;

import WorkspaceSwitcher from './components/workspace-switcher.vue';

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();
const authStore = useAuthStore();
const accessStore = useAccessStore();
const { destroyWatermark, updateWatermark } = useWatermark();
const { isDark } = usePreferences();

// 自定义布局绕开了 Vben BasicLayout，需自行测算内容区高度并写入
// --vben-layout-content-height，否则 <Page auto-content-height> 的 calc 失效。
// contentElement 通过模板 ref="contentElement" 绑定（vue-tsc 不识别此用法，故显式引用）。
const { contentElement } = useLayoutContentStyle();
void contentElement;

const sidebarTheme = computed(() => (isDark.value ? 'dark' : 'light'));

// 侧栏折叠（图标窄条 ↔ 展开），状态持久化
const collapsed = ref(localStorage.getItem('scs-sidebar-collapsed') === '1');
function toggleCollapsed() {
  collapsed.value = !collapsed.value;
  localStorage.setItem('scs-sidebar-collapsed', collapsed.value ? '1' : '0');
}

// 响应式：< 1024px 侧栏改为抽屉（覆盖在内容上，默认隐藏）
const isMobile = ref(false);
const mobileOpen = ref(false);
let mql: MediaQueryList | undefined;
function syncMobile(e: { matches: boolean }) {
  isMobile.value = e.matches;
  if (!e.matches) mobileOpen.value = false;
}
onMounted(() => {
  mql = window.matchMedia('(max-width: 1023px)');
  syncMobile(mql);
  mql.addEventListener('change', syncMobile);
});
onBeforeUnmount(() => mql?.removeEventListener('change', syncMobile));

// 顶栏按钮：移动端切抽屉，桌面端切图标栏
function toggleSidebar() {
  if (isMobile.value) mobileOpen.value = !mobileOpen.value;
  else toggleCollapsed();
}
// 移动端导航后收起抽屉
function closeMobile() {
  if (isMobile.value) mobileOpen.value = false;
}
// 实际折叠态：移动端抽屉内容始终展开
const effectiveCollapsed = computed(() => !isMobile.value && collapsed.value);

const userMenus = computed(() => [
  {
    handler: () => {
      router.push({ name: 'Profile' });
    },
    icon: 'lucide:user',
    text: $t('page.auth.profile'),
  },
]);

const avatar = computed(() => {
  return userStore.userInfo?.avatar ?? preferences.app.defaultAvatar;
});


/** 翻译菜单名称 */
function wrapperMenus(menus: MenuRecordRaw[]) {
  return mapTree(menus, (item) => ({ ...cloneDeep(item), name: $t(item.name) }));
}

/** 顶层菜单即 workspace */
const workspaces = computed(() =>
  (accessStore.accessMenus as MenuRecordRaw[]).filter(
    (item) => item.show !== false,
  ),
);

/** 菜单子树是否包含某 path（叶子精确命中）。 */
function menuContains(node: MenuRecordRaw, path: string): boolean {
  return (
    node.path === path ||
    (node.children ?? []).some((c) => menuContains(c, path))
  );
}

/** 当前路由命中的 workspace */
const activeWorkspace = computed(() => {
  const path = route.path;
  // 1) 精确：route 命中某 workspace 子树内的菜单叶子。
  //    支持跨前缀分组（如「系统管理」含 /monitor/*、/platform/* 叶子），不能只靠路径前缀。
  const byTree = workspaces.value.find((ws) => menuContains(ws, path));
  if (byTree) return byTree;
  // 2) 回退：最长路径前缀匹配（兼容详情页 /xxx/:id、hideInMenu 等不在菜单树的路由）
  let matched: MenuRecordRaw | undefined;
  for (const ws of workspaces.value) {
    const base = ws.path.endsWith('/') ? ws.path : `${ws.path}/`;
    if (path === ws.path || path.startsWith(base)) {
      if (!matched || ws.path.length > matched.path.length) {
        matched = ws;
      }
    }
  }
  return matched ?? workspaces.value[0];
});

/** 侧栏只显示当前 workspace 的子菜单 */
const sidebarMenus = computed(() => {
  const ws = activeWorkspace.value;
  if (!ws) return [];
  return wrapperMenus(ws.children?.length ? ws.children : [ws]);
});

const wrappedWorkspaces = computed(() => wrapperMenus(workspaces.value));
const wrappedActiveWorkspace = computed(() =>
  activeWorkspace.value
    ? { ...activeWorkspace.value, name: $t(activeWorkspace.value.name) }
    : undefined,
);

/** 递归取第一个叶子节点的路径，作为 workspace 的 home */
function firstLeafPath(node: MenuRecordRaw): string {
  let cur: MenuRecordRaw = node;
  while (cur.children?.length) {
    cur = cur.children.find((c) => c.show !== false) ?? cur.children[0]!;
  }
  return cur.path || node.path;
}

function handleWorkspaceSelect(ws: MenuRecordRaw) {
  router.push(firstLeafPath(ws));
  closeMobile();
}

function handleMenuSelect(key: string) {
  router.push(key);
  closeMobile();
}

async function handleLogout() {
  await authStore.logout(false);
}

watch(
  () => ({
    enable: preferences.app.watermark,
    content: preferences.app.watermarkContent,
    isDark: isDark.value,
  }),
  async ({ enable, content }) => {
    if (enable) {
      await updateWatermark({
        content:
          content ||
          `${userStore.userInfo?.username} - ${userStore.userInfo?.realName}`,
      });
    } else {
      destroyWatermark();
    }
  },
  { immediate: true },
);
</script>

<template>
  <div class="bg-background flex h-full w-full overflow-hidden">
    <!-- 左侧：单 workspace 侧栏 -->
    <!-- 移动端抽屉遮罩 -->
    <div
      v-if="isMobile && mobileOpen"
      class="fixed inset-0 z-[55] bg-black/40"
      @click="mobileOpen = false"
    ></div>
    <!-- 左侧：单 workspace 侧栏（桌面在流，移动端抽屉） -->
    <aside
      :class="[
        'bg-sidebar border-border flex flex-col border-r transition-all duration-200',
        effectiveCollapsed ? 'is-collapsed' : '',
        isMobile
          ? [
              'fixed inset-y-0 left-0 z-[60] w-[248px] shadow-2xl',
              mobileOpen ? 'translate-x-0' : '-translate-x-full',
            ]
          : ['shrink-0', collapsed ? 'w-[60px]' : 'w-[248px]'],
      ]"
    >
      <!-- 顶部：workspace 切换器 -->
      <div class="border-border border-b p-2">
        <WorkspaceSwitcher
          :active="wrappedActiveWorkspace"
          :collapsed="effectiveCollapsed"
          :workspaces="wrappedWorkspaces"
          @select="handleWorkspaceSelect"
        />
      </div>

      <!-- 当前 workspace 的菜单 -->
      <LayoutMenu
        :accordion="preferences.navigation.accordion"
        :collapse="effectiveCollapsed"
        :collapse-show-title="false"
        :default-active="route.path"
        :menus="sidebarMenus"
        :rounded="true"
        :theme="sidebarTheme"
        class="min-h-0 flex-1 overflow-y-auto px-2 py-1"
        mode="vertical"
        @select="handleMenuSelect"
      />

      <!-- 底部：用户 + 明暗切换 -->
      <div
        :class="[
          'border-border gap-1 border-t p-2',
          effectiveCollapsed ? 'flex flex-col items-center' : 'flex items-center',
        ]"
      >
        <div
          :class="effectiveCollapsed ? 'flex justify-center' : 'min-w-0 flex-1'"
        >
          <UserDropdown
            :avatar="avatar"
            :menus="userMenus"
            :text="userStore.userInfo?.realName"
            @clear-preferences-and-logout="handleLogout"
            @logout="handleLogout"
          />
        </div>
        <!-- 明暗切换（保持在侧栏底部，不挪走） -->
        <ThemeToggle />
      </div>
    </aside>

    <!-- 右侧：内容区 -->
    <main class="flex min-w-0 flex-1 flex-col overflow-hidden">
      <!-- 顶栏：折叠按钮 + 面包屑 -->
      <div
        class="border-border flex h-11 shrink-0 items-center gap-1 border-b pr-5 pl-2"
      >
        <button
          type="button"
          :title="
            isMobile ? '菜单' : collapsed ? '展开侧栏' : '收起侧栏'
          "
          class="text-muted-foreground hover:bg-accent hover:text-foreground flex size-8 shrink-0 items-center justify-center rounded-md transition-colors"
          @click="toggleSidebar"
        >
          <IconifyIcon
            :icon="
              isMobile
                ? 'lucide:menu'
                : collapsed
                  ? 'lucide:panel-left-open'
                  : 'lucide:panel-left-close'
            "
            class="size-4"
          />
        </button>
        <Breadcrumb :show-home="true" :show-icon="true" />
        <!-- 页面级操作投送点：各页用 <PageActions> teleport 进来（学 ERPNext 顶栏右侧） -->
        <div id="page-actions" class="ml-auto flex items-center gap-2"></div>
      </div>
      <div
        ref="contentElement"
        class="bg-background-deep min-h-0 flex-1 overflow-hidden"
      >
        <LayoutContent class="h-full" />
      </div>
    </main>

    <!-- 覆盖层 -->
    <AuthenticationLoginExpiredModal
      v-model:open="accessStore.loginExpired"
      :avatar="avatar"
    >
      <LoginForm />
    </AuthenticationLoginExpiredModal>
    <Transition v-if="preferences.widget.lockScreen" name="slide-up">
      <LockScreen v-if="accessStore.isLockScreen" :avatar="avatar" @to-login="handleLogout" />
    </Transition>

    <!-- 开发态用户切换器：仅 dev 构建可见，避免冒充工具进入生产 -->
    <DevUserSwitcher v-if="isDevBuild" />
  </div>
</template>

<style scoped>
/* 折叠态：让用户头像在 60px 窄条里居中（中和 UserDropdown 触发器自带的左右边距） */
.is-collapsed :deep(.cursor-pointer.rounded-full) {
  margin-left: 0;
  margin-right: 0;
}

/* 折叠态：菜单项统一成 36×36 居中方块（与切换器/通知/头像同轴、同尺寸、同圆角）
   Vben 菜单 ul 默认右 8/左 0 不对称内边距，先抹平再用 margin auto 居中 */
.is-collapsed :deep(.vben-menu.is-vertical) {
  padding-right: 0 !important;
  padding-left: 0 !important;
}

.is-collapsed :deep(.vben-menu-item) {
  width: 36px !important;
  min-height: 36px !important;
  height: 36px !important;
  margin: 4px auto !important;
  padding: 0 !important;
  border-radius: 6px !important;
}

.is-collapsed :deep(.vben-menu-item .vben-menu-tooltip__trigger) {
  width: 36px !important;
  height: 36px !important;
  padding: 0 !important;
}
</style>
