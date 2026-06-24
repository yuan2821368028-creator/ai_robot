<script setup lang="ts">
// 占位组件：basic.vue 在 dev build 下引用 `#/views/hr/_opt/DevUserSwitcher.vue`，
// 但 hr 模块视图未随脚手架提供。此处补一个 no-op 占位以解析该 import、让布局正常渲染。
// 待 hr 模块视图就位后替换为真实的开发态用户切换器。
</script>

<template>
  <span />
</template>
