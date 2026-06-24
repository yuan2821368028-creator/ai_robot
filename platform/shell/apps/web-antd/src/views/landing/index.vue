<script setup lang="ts">
import { reactive, ref } from 'vue';

import { Button, Input, message, Select } from 'ant-design-vue';

import { bffPost } from '#/api/bff';

const CATEGORIES = [
  { label: '新茶饮', value: 'tea_drinks' },
  { label: '现磨咖啡', value: 'coffee' },
  { label: '无糖饮料', value: 'beverage' },
  { label: '国货美妆', value: 'cosmetics' },
  { label: '运动品牌', value: 'sportswear' },
  { label: '户外/防晒服饰', value: 'outdoor_apparel' },
  { label: '智能手机', value: 'smartphone' },
  { label: '新能源汽车', value: 'ev' },
  { label: '智能家居清洁', value: 'smart_home' },
  { label: '大家电', value: 'home_appliance' },
];

const form = reactive({ brandName: '', category: undefined as string | undefined, website: '' });
const submitting = ref(false);
const result = ref<null | { cached: boolean; diagnosisId: string }>(null);

async function submit() {
  if (form.brandName.trim().length < 2) {
    message.warning('请输入品牌名（至少 2 个字）');
    return;
  }
  submitting.value = true;
  try {
    result.value = await bffPost<{ cached: boolean; diagnosisId: string }>(
      '/diagnose/submit',
      {
        brandName: form.brandName.trim(),
        category: form.category,
        website: form.website.trim() || undefined,
      },
    );
    message.success(result.value.cached ? '已有最新诊断，直接出结果' : '已开始诊断');
  } catch (error) {
    message.error(`提交失败：${String(error)}`);
  }
  submitting.value = false;
}
</script>

<template>
  <div class="landing">
    <header class="landing__bar">
      <span class="landing__logo">SEENGEO<span class="dot">·</span></span>
    </header>

    <main class="landing__main">
      <section class="hero">
        <h1 class="hero__title">
          <span>Be Seen<span class="dot">.</span></span>
          <span>Be Cited<span class="dot">.</span></span>
          <span>Be Chosen<span class="dot">.</span></span>
        </h1>
        <p class="hero__sub">30 秒输入你的品牌名，立即看到 5 个主流 LLM 怎么描述你</p>
        <p class="hero__stat">已扫描 27 个品牌 · 累计 80980+ LLM 真实回答</p>
      </section>

      <section class="panel">
        <div class="panel__tag">中文品牌 · AI 可见度诊断台</div>
        <div class="panel__field">
          <label>品牌名（中文，2–64 字）<span class="req">*</span></label>
          <Input
            v-model:value="form.brandName"
            size="large"
            placeholder="例如：喜茶"
            @press-enter="submit"
          />
        </div>
        <div class="panel__row">
          <div class="panel__field">
            <label>类目（可选）</label>
            <Select
              v-model:value="form.category"
              size="large"
              allow-clear
              placeholder="选择类目"
              :options="CATEGORIES"
              style="width: 100%"
            />
          </div>
          <div class="panel__field">
            <label>官网（可选）</label>
            <Input v-model:value="form.website" size="large" placeholder="https://" />
          </div>
        </div>
        <Button
          class="panel__cta"
          type="primary"
          size="large"
          block
          :loading="submitting"
          @click="submit"
        >
          立即免费诊断
        </Button>
        <p class="panel__note">免费 · 无需注册 · 30 秒出结果</p>

        <div v-if="result" class="panel__result">
          {{ result.cached ? '已有最新结果' : '诊断已入队' }} ·
          ID {{ result.diagnosisId.slice(0, 8) }}
          <span class="panel__hint">（worker 配好 LLM key 后出可见度评分）</span>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped>
.landing {
  min-height: 100vh;
  background: #0a0a0a;
  color: #f5f3ef;
  padding: 32px clamp(24px, 6vw, 96px);
  box-sizing: border-box;
}
.landing__bar {
  margin-bottom: clamp(40px, 8vh, 120px);
}
.landing__logo {
  font-size: 18px;
  letter-spacing: 2px;
  color: #d6d3cc;
}
.dot {
  color: #ff5a1f;
}
.landing__main {
  display: flex;
  flex-wrap: wrap;
  gap: clamp(32px, 6vw, 80px);
  align-items: center;
}
.hero {
  flex: 1 1 480px;
}
.hero__title {
  margin: 0;
  font-family: Georgia, 'Times New Roman', serif;
  font-weight: 600;
  line-height: 1.04;
  font-size: clamp(56px, 9vw, 132px);
  color: #f5f3ef;
  display: flex;
  flex-direction: column;
}
.hero__sub {
  margin: 28px 0 8px;
  font-size: clamp(18px, 2vw, 24px);
  color: #b8b4ac;
  max-width: 460px;
}
.hero__stat {
  margin: 0;
  font-size: 13px;
  letter-spacing: 1px;
  color: #6f6b63;
}
.panel {
  flex: 0 1 420px;
  background: #141414;
  border: 1px solid #232323;
  border-radius: 4px;
  padding: 28px;
}
.panel__tag {
  color: #ff5a1f;
  font-size: 15px;
  margin-bottom: 22px;
}
.panel__field {
  flex: 1;
  margin-bottom: 18px;
}
.panel__field label {
  display: block;
  font-size: 13px;
  color: #8c887f;
  margin-bottom: 8px;
}
.req {
  color: #ff5a1f;
}
.panel__row {
  display: flex;
  gap: 14px;
}
.panel__cta {
  height: 52px;
  font-size: 17px;
  background: #ff5a1f;
  border-color: #ff5a1f;
}
.panel__cta:hover {
  background: #ff6f3c !important;
  border-color: #ff6f3c !important;
}
.panel__note {
  text-align: center;
  color: #6f6b63;
  font-size: 12px;
  margin: 12px 0 0;
}
.panel__result {
  margin-top: 18px;
  padding: 12px 14px;
  border: 1px solid #2c2c2c;
  border-radius: 4px;
  font-size: 13px;
  color: #cfcbc3;
}
.panel__hint {
  color: #6f6b63;
}
</style>
