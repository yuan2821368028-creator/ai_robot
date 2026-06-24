<script lang="ts" setup>
import { ThemeToggle } from '@vben/layouts';

import tegeneLogo from '#/assets/login/tegene-t.svg';
</script>

<template>
  <div class="scs-login">
    <div class="scs-login__bg"></div>
    <div class="scs-login__overlay"></div>
    <div class="scs-login__wave"></div>

    <div class="scs-login__toolbar">
      <ThemeToggle />
    </div>

    <img :src="tegeneLogo" alt="天工群聊机器人" class="scs-login__logo" />

    <section class="scs-login__copy" aria-label="天工群聊机器人">
      <p>TIANGONG ROBOT</p>
      <h1>天工<br />群聊机器人</h1>
      <span class="scs-login__divider"></span>
      <strong>TIANGONG Group Chat Bot</strong>
    </section>

    <section class="scs-login__card">
      <RouterView />
    </section>
  </div>
</template>

<style scoped>
.scs-login {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: clamp(32px, 5vw, 80px);
  box-sizing: border-box;
  width: 100%;
  max-width: 100vw;
  min-height: 100vh;
  padding: 64px clamp(28px, 5vw, 80px);
  overflow: hidden;
}

.scs-login__bg {
  position: absolute;
  inset: -24px;
  background-image: url('../assets/login/warehouse-bg.jpg');
  background-size: cover;
  background-position: center 42%;
  /* 低分辨率小图 + 轻模糊：秒开，又能看清仓库实景 */
  filter: blur(2px) saturate(1.06);
  transform: scale(1.04);
}

.scs-login__overlay {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(
      90deg,
      rgba(4, 15, 31, 0.62) 0%,
      rgba(6, 22, 41, 0.34) 46%,
      rgba(5, 20, 38, 0.16) 100%
    ),
    linear-gradient(
      180deg,
      rgba(6, 24, 45, 0.08) 0%,
      rgba(3, 12, 25, 0.1) 54%,
      rgba(3, 12, 25, 0.26) 100%
    );
}

.scs-login__wave {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: clamp(58px, 10vh, 104px);
  background-image: url('../assets/login/data-wave.png');
  background-repeat: no-repeat;
  background-size: 118% auto;
  background-position: center bottom;
  opacity: 0.78;
  filter: saturate(1.18) brightness(1.18);
  mask-image: linear-gradient(180deg, transparent 0%, #000 34%, #000 100%);
  pointer-events: none;
}

.scs-login__toolbar {
  position: absolute;
  top: 18px;
  right: clamp(24px, 5vw, 64px);
  z-index: 3;
}

.scs-login__logo {
  position: absolute;
  top: 36px;
  left: clamp(32px, 7vw, 116px);
  z-index: 2;
  width: clamp(46px, 4vw, 60px);
  height: auto;
  padding: 9px;
  background: rgba(255, 255, 255, 0.92);
  border-radius: 14px;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.26);
}

.scs-login__copy {
  position: relative;
  z-index: 2;
  flex: 1 1 auto;
  min-width: 0;
  max-width: 650px;
  color: #fff;
}

.scs-login__copy p {
  margin: 0 0 18px;
  font-size: 15px;
  font-weight: 800;
  line-height: 1;
  color: rgba(191, 222, 255, 0.92);
}

.scs-login__copy h1 {
  margin: 0;
  max-width: 650px;
  font-size: clamp(40px, 4.1vw, 62px);
  font-weight: 900;
  line-height: 1.16;
  color: #fff;
  text-shadow: 0 20px 42px rgba(0, 0, 0, 0.35);
}

.scs-login__divider {
  display: block;
  width: 72px;
  height: 5px;
  margin: 30px 0 22px;
  background: linear-gradient(90deg, #4f8cff, #7bd7ff);
  box-shadow: 0 0 22px rgba(80, 164, 255, 0.62);
}

.scs-login__copy strong {
  display: block;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.5;
  color: rgba(255, 255, 255, 0.82);
}

.scs-login__card {
  position: relative;
  z-index: 2;
  flex: 0 1 420px;
  width: 420px;
  max-width: 100%;
  min-width: 0;
  padding: 42px 38px 34px;
  margin-top: 38px;
  /* 跟随 vben 主题：浅色=浅卡片、深色=深卡片，明暗切换效果明显 */
  border: 1px solid hsl(var(--border));
  border-radius: var(--radius);
  background: hsl(var(--background) / 88%);
  box-shadow: 0 24px 64px rgba(4, 15, 33, 0.28);
  backdrop-filter: blur(12px);
}

@media (max-width: 900px) {
  .scs-login {
    grid-template-columns: 1fr;
    justify-items: center;
    padding: 102px 20px 64px;
  }

  .scs-login__logo {
    top: 26px;
    left: 24px;
    width: 48px;
  }

  .scs-login__copy {
    max-width: 430px;
    justify-self: stretch;
  }

  .scs-login__copy h1 {
    font-size: 34px;
  }

  .scs-login__card {
    justify-self: center;
    margin-top: 0;
  }
}

@media (max-width: 520px) {
  .scs-login {
    padding: 92px 16px 58px;
  }

  .scs-login__copy {
    display: none;
  }

  .scs-login__card {
    padding: 34px 24px 28px;
  }
}
</style>
