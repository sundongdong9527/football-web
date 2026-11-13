<template>
  <div class="landing-layout">
    <el-header height="64px" class="landing-layout__header">
      <Header />
    </el-header>
    <main class="landing-layout__body">
      <router-view />
    </main>
  </div>
</template>

<script setup lang="ts">
import Header from '@/components/Header/index.vue';
</script>

<style lang="less" scoped>
.landing-layout {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 100%;
  box-sizing: border-box;
  overflow: hidden;
  background: transparent;
}

.landing-layout__header {
  flex-shrink: 0;
  padding: 0;
  height: 64px !important;
  box-sizing: border-box;
  background: rgba(255, 252, 248, 0.66);
  backdrop-filter: blur(20px) saturate(1.15);
  -webkit-backdrop-filter: blur(20px) saturate(1.15);
  border-bottom: 1px solid rgba(255, 255, 255, 0.55);
}

.landing-layout__body {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 0;
  overflow: auto;
  box-sizing: border-box;
}
</style>
