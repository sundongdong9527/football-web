<template>
  <div class="login-page">
    <div class="login-ambience" aria-hidden="true">
      <span class="orb orb-a" />
      <span class="orb orb-b" />
      <span class="orb orb-c" />
    </div>
    <section class="login-card">
      <LoginForm />
    </section>
  </div>
</template>

<script setup lang="ts">
import LoginForm from './components/login-form.vue';
</script>

<style lang="less" scoped>
.login-page {
  position: relative;
  isolation: isolate;
  min-height: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32px 20px;
  box-sizing: border-box;
  overflow: hidden;
}

.login-ambience {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
}

.orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(8px);
}

.orb-a {
  width: 420px;
  height: 420px;
  left: calc(50% - 380px);
  top: calc(50% - 280px);
  background: radial-gradient(circle at 40% 40%, rgba(58, 175, 154, 0.42), rgba(58, 175, 154, 0) 68%);
}

.orb-b {
  width: 480px;
  height: 480px;
  left: calc(50% + 40px);
  top: calc(50% - 40px);
  background: radial-gradient(circle at 40% 40%, rgba(255, 196, 150, 0.38), rgba(255, 196, 150, 0) 70%);
}

.orb-c {
  width: 260px;
  height: 260px;
  left: calc(50% - 80px);
  top: calc(50% - 220px);
  background: radial-gradient(circle at 50% 50%, rgba(125, 206, 192, 0.35), rgba(125, 206, 192, 0) 72%);
}

.login-card {
  position: relative;
  z-index: 1;
  isolation: isolate;
  width: min(440px, 100%);
  padding: 40px 40px 36px;
  border-radius: 32px;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.78);
  box-shadow:
    0 28px 80px rgba(92, 58, 32, 0.16),
    0 0 0 1px rgba(58, 175, 154, 0.06),
    inset 0 1px 0 rgba(255, 255, 255, 0.82);
}

.login-card::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  border-radius: inherit;
  background: linear-gradient(
    180deg,
    rgba(255, 252, 248, 0.58) 0%,
    rgba(255, 250, 245, 0.42) 100%
  );
  backdrop-filter: blur(32px) saturate(1.35);
  -webkit-backdrop-filter: blur(32px) saturate(1.35);
}

.login-card::after {
  content: "";
  position: absolute;
  top: 0;
  left: 28px;
  right: 28px;
  height: 2px;
  z-index: 1;
  pointer-events: none;
  border-radius: 999px;
  background: linear-gradient(
    90deg,
    rgba(58, 175, 154, 0),
    rgba(58, 175, 154, 0.7),
    rgba(58, 175, 154, 0)
  );
}

.login-card > :deep(*) {
  position: relative;
  z-index: 2;
}

@media (max-width: 520px) {
  .login-card {
    padding: 28px 22px 24px;
    border-radius: 26px;
  }
}
</style>
