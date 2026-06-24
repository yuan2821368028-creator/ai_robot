import {
  defineOverridesPreferences,
  definePreferencesExtension,
} from '@vben/preferences';

interface WebAntdPreferencesExtension {
  defaultTableSize: number;
  enableFormFullscreen: boolean;
  reportTitle: string;
  tenantMode: 'multi' | 'single';
}

/**
 * @description 项目配置文件
 * 只需要覆盖项目中的一部分配置，不需要的配置不用覆盖，会自动使用默认配置
 * !!! 更改配置后请清空缓存，否则可能不生效
 */
export const overridesPreferences = defineOverridesPreferences({
  // overrides
  app: {
    name: '天工群聊机器人',
    // 菜单/路由由平台 BFF 下发（/api/modules + /api/me/permissions）
    accessMode: 'backend',
    // 默认落到通用工作台，避免 starter 绑定具体业务落地页。
    defaultHomePath: '/wecom-bot/groups',
    // 平台使用可选 OIDC 身份源，不走 Vben 自带的 refresh token 流程
    enableRefreshToken: false,
  },
  // 关闭路由过渡：模块页面多为多根节点(fragment)，<Transition mode="out-in"> 遇到非元素根
  // 在快速切换时会卡死 leave/enter，导致 RouterView 渲染空白(连切几个菜单就白屏)。关掉即走无过渡分支。
  transition: {
    enable: false,
  },
  // 默认跟随系统主题(Vben 自带默认是 dark)。auto = 读 prefers-color-scheme 并随系统动态切换。
  theme: {
    mode: 'auto',
  },
});

export const preferencesExtension =
  definePreferencesExtension<WebAntdPreferencesExtension>({
    tabLabel: 'preferences.antd.tabLabel',
    title: 'preferences.antd.title',
    fields: [
      {
        component: 'switch',
        defaultValue: true,
        key: 'enableFormFullscreen',
        label: 'preferences.antd.fields.enableFormFullscreen.label',
        tip: 'preferences.antd.fields.enableFormFullscreen.tip',
      },
      {
        component: 'select',
        defaultValue: 'single',
        key: 'tenantMode',
        label: 'preferences.antd.fields.tenantMode.label',
        options: [
          {
            label: 'preferences.antd.fields.tenantMode.options.single.label',
            value: 'single',
          },
          {
            label: 'preferences.antd.fields.tenantMode.options.multi.label',
            value: 'multi',
          },
        ],
      },
      {
        component: 'number',
        componentProps: {
          max: 200,
          min: 10,
          step: 10,
        },
        defaultValue: 20,
        key: 'defaultTableSize',
        label: 'preferences.antd.fields.defaultTableSize.label',
      },
      {
        component: 'input',
        defaultValue: '',
        key: 'reportTitle',
        label: 'preferences.antd.fields.reportTitle.label',
        placeholder: 'preferences.antd.fields.reportTitle.placeholder',
      },
    ],
  });
