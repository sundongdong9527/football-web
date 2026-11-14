<template>
  <div class="login-page">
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
  min-height: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32px 20px;
  box-sizing: border-box;
}

.login-card {
  position: relative;
  isolation: isolate;
  width: min(420px, 100%);
  padding: 36px 36px 32px;
  border-radius: 32px;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.7);
  box-shadow:
    0 24px 60px rgba(92, 58, 32, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.72);
}

.login-card::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  border-radius: inherit;
  background: var(--lp-glass-shell, rgba(255, 250, 245, 0.46));
  backdrop-filter: blur(28px) saturate(1.25);
  -webkit-backdrop-filter: blur(28px) saturate(1.25);
}

.login-card > :deep(*) {
  position: relative;
  z-index: 1;
}
</style>
