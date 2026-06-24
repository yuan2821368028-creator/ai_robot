<script setup lang="ts">
import { shallowRef, watch } from 'vue';
import { useRoute } from 'vue-router';

// 运行期动态加载业务模块的前端 remote（Module Federation runtime）。
// remoteEntry 来自 /api/modules；remote 尚未构建/注册时优雅降级为占位。
const route = useRoute();
const comp = shallowRef<any>(null);
const status = shallowRef<'loading' | 'missing' | 'ok'>('loading');

let inited = false;
async function load() {
  comp.value = null;
  status.value = 'loading';
  const meta = route.meta as any;
  if (!meta.remoteName || !meta.remoteEntry) {
    status.value = 'missing';
    return;
  }
  try {
    const { init, loadRemote, registerRemotes } = await import(
      '@module-federation/runtime'
    );
    if (!inited) {
      init({ name: 'shell', remotes: [] });
      inited = true;
    }
    registerRemotes([{ entry: meta.remoteEntry, name: meta.remoteName }], {
      force: true,
    });
    const exposed = String(meta.exposed ?? './App').replace('./', '');
    const m: any = await loadRemote(`${meta.remoteName}/${exposed}`);
    comp.value = m?.default ?? m;
    status.value = 'ok';
  } catch {
    status.value = 'missing';
  }
}
watch(() => route.path, load, { immediate: true });
</script>

<template>
  <component :is="comp" v-if="status === 'ok' && comp" />
  <div v-else-if="status === 'loading'" class="ph">加载模块中…</div>
  <div v-else class="ph">
    <h3>{{ (route.meta as any).title ?? '模块' }}</h3>
    <p>该模块的前端 remote 尚未构建或未注册。</p>
    <p>
      <small>
        路由 {{ route.path }} 已被门户识别；接入模块前端（Module Federation
        expose <code>./App</code>）后此处自动渲染。
      </small>
    </p>
  </div>
</template>

<style scoped>
.ph {
  padding: 24px;
  color: var(--foreground, #888);
}
.ph h3 {
  margin: 0 0 8px;
}
.ph small {
  color: #999;
}
</style>
