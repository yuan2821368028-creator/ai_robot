import { defineConfig } from '@vben/vite-config';

export default defineConfig(async () => {
  return {
    application: {},
    vite: {
      server: {
        proxy: {
          // 平台 BFF（NestJS, 默认 :7000, 前缀 /api）。可用 BFF_TARGET 覆盖。
          '/api': {
            changeOrigin: true,
            target: process.env.BFF_TARGET || 'http://localhost:7000',
            ws: true,
          },
        },
      },
    },
  };
});
