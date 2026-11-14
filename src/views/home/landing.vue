<template>
  <div class="landing-hero">
    <div class="landing-hero__content">
      <h1 class="landing-hero__title">Football Web</h1>
      <p class="landing-hero__desc">虚拟币合约 · 交易记录与统计分析</p>
      <router-link to="/app/contain" class="landing-hero__cta">进入全部功能</router-link>
    </div>
  </div>
</template>

<script setup lang="ts">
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

.landing-hero__content {
  position: relative;
  z-index: 1;
  text-align: center;
  padding: 36px 40px 32px;
  max-width: 640px;
  border-radius: 36px;
  background: rgba(255, 252, 248, 0.78);
  backdrop-filter: blur(28px) saturate(1.2);
  -webkit-backdrop-filter: blur(28px) saturate(1.2);
  border: 1px solid rgba(255, 255, 255, 0.7);
  box-shadow: 0 24px 60px rgba(92, 58, 32, 0.12);
}

.landing-hero__title {
  margin: 0 0 12px;
  font-size: clamp(1.75rem, 4vw, 2.5rem);
  font-weight: 700;
  letter-spacing: -0.03em;
  color: #3A2C24;
}

.landing-hero__desc {
  margin: 0 0 28px;
  font-size: clamp(0.95rem, 2vw, 1.1rem);
  line-height: 1.6;
  color: #8B6A55;
}

.landing-hero__cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 12px 28px;
  border-radius: 999px;
  font-size: 15px;
  font-weight: 600;
  color: #fff;
  text-decoration: none;
  background: linear-gradient(180deg, #f3b49a 0%, #F07D58 100%);
  box-shadow: 0 8px 20px rgba(224, 122, 95, 0.28);
  transition:
    transform 0.15s ease,
    box-shadow 0.2s ease;
}

.landing-hero__cta:hover {
  transform: translateY(-1px);
  box-shadow: 0 12px 28px rgba(224, 122, 95, 0.36);
}
</style>
