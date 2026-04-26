<template>
  <div class="landing-hero">
    <img class="landing-hero__img" :src="heroSrc" alt="" />
    <div class="landing-hero__mask" aria-hidden="true" />
    <div class="landing-hero__content">
      <h1 class="landing-hero__title">Football Web</h1>
      <p class="landing-hero__desc">虚拟币合约 · 交易记录与统计分析</p>
      <router-link to="/app/contain" class="landing-hero__cta">进入全部功能</router-link>
    </div>
  </div>
</template>

<script setup lang="ts">
import heroSrc from '@/assets/images/banner2.svg';
</script>

<style lang="less" scoped>
.landing-hero {
  position: relative;
  width: 100%;
  min-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}

.landing-hero__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
}

.landing-hero__mask {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    120deg,
    rgba(15, 23, 42, 0.55) 0%,
    rgba(15, 23, 42, 0.25) 45%,
    rgba(15, 23, 42, 0.5) 100%
  );
}

.landing-hero__content {
  position: relative;
  z-index: 1;
  text-align: center;
  padding: 24px 20px;
  max-width: 640px;
}

.landing-hero__title {
  margin: 0 0 12px;
  font-size: clamp(1.75rem, 4vw, 2.5rem);
  font-weight: 800;
  letter-spacing: -0.02em;
  color: #fff;
  text-shadow: 0 2px 24px rgba(0, 0, 0, 0.35);
}

.landing-hero__desc {
  margin: 0 0 28px;
  font-size: clamp(0.95rem, 2vw, 1.1rem);
  line-height: 1.6;
  color: rgba(255, 255, 255, 0.92);
}

.landing-hero__cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 12px 28px;
  border-radius: 12px;
  font-size: 15px;
  font-weight: 600;
  color: #0f172a;
  text-decoration: none;
  background: #fff;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.18);
  transition:
    transform 0.15s ease,
    box-shadow 0.2s ease;
}

.landing-hero__cta:hover {
  transform: translateY(-1px);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.22);
}
</style>
