<script lang="ts" setup>
import type { VbenFormSchema } from '@vben/common-ui';
import type { BasicOption } from '@vben/types';

import { computed, markRaw } from 'vue';

import { AuthenticationLogin, SliderCaptcha, z } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { useAuthStore } from '#/store';

defineOptions({ name: 'Login' });

const authStore = useAuthStore();

const MOCK_USER_OPTIONS: BasicOption[] = [
  {
    label: 'Super',
    value: 'vben',
  },
  {
    label: 'Admin',
    value: 'admin',
  },
  {
    label: 'User',
    value: 'jack',
  },
];

const formSchema = computed((): VbenFormSchema[] => {
  return [
    {
      component: 'VbenSelect',
      componentProps: {
        options: MOCK_USER_OPTIONS,
        placeholder: $t('authentication.selectAccount'),
      },
      fieldName: 'selectAccount',
      label: $t('authentication.selectAccount'),
      rules: z
        .string()
        .min(1, { message: $t('authentication.selectAccount') })
        .optional()
        .default('vben'),
    },
    {
      component: 'VbenInput',
      componentProps: {
        placeholder: $t('authentication.usernameTip'),
      },
      dependencies: {
        trigger(values, form) {
          if (values.selectAccount) {
            const findUser = MOCK_USER_OPTIONS.find(
              (item) => item.value === values.selectAccount,
            );
            if (findUser) {
              form.setValues({
                password: '123456',
                username: findUser.value,
              });
            }
          }
        },
        triggerFields: ['selectAccount'],
      },
      fieldName: 'username',
      label: $t('authentication.username'),
      rules: z.string().min(1, { message: $t('authentication.usernameTip') }),
    },
    {
      component: 'VbenInputPassword',
      componentProps: {
        placeholder: $t('authentication.password'),
      },
      fieldName: 'password',
      label: $t('authentication.password'),
      rules: z.string().min(1, { message: $t('authentication.passwordTip') }),
    },
    {
      component: markRaw(SliderCaptcha),
      fieldName: 'captcha',
      rules: z.boolean().refine((value) => value, {
        message: $t('authentication.verifyRequiredTip'),
      }),
    },
  ];
});
</script>

<template>
  <AuthenticationLogin
    :form-schema="formSchema"
    :loading="authStore.loginLoading"
    :show-code-login="false"
    :show-third-party-login="false"
    :show-register="false"
    @submit="authStore.authLogin"
  >
    <template #title>
      <div class="scs-card-head">
        <span class="scs-card-eyebrow">账号登录</span>
        <h3 class="scs-card-title">天工群聊机器人</h3>
        <p class="scs-card-sub">TIANGONG Group Chat Bot</p>
      </div>
    </template>
  </AuthenticationLogin>
</template>

<style scoped>
.scs-card-head {
  margin-bottom: 26px;
}

.scs-card-eyebrow {
  display: block;
  margin-bottom: 14px;
  font-size: 14px;
  font-weight: 700;
  color: hsl(var(--primary));
}

.scs-card-title {
  margin: 0 0 9px;
  font-size: 24px;
  font-weight: 800;
  line-height: 1.25;
  color: hsl(var(--foreground));
}

.scs-card-sub {
  margin: 0;
  font-size: 13px;
  color: hsl(var(--muted-foreground));
}

/* 仅保留扫码登录时，让按钮占满整行（后期接企业微信登录） */
:deep(.w-1\/2) {
  width: 100%;
  margin-left: 0;
}
</style>
