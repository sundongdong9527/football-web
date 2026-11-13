<template>
  <div class="common-layout lp-app-shell">
    <el-container class="layout-root">
      <LeftMenu />
      <el-container direction="vertical" class="layout-main-col">
        <el-header height="64px" class="layout-header">
          <Header />
        </el-header>
        <el-main class="main-content">
          <router-view />
        </el-main>
      </el-container>
    </el-container>
  </div>
</template>

<script setup lang="ts">
import Header from '@/components/Header/index.vue';
import LeftMenu from '@/components/LeftMenu/index.vue';
</script>

<style lang="less" scoped>
.common-layout {
  height: 100%;
  min-height: 100%;
  box-sizing: border-box;
  background: transparent;
}

:global(html.dark) .common-layout {
  background: transparent;
}

.layout-root {
  height: 100%;
  min-height: 0;
}

.layout-main-col {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.layout-header {
  padding: 0;
  height: 64px !important;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  box-sizing: border-box;
  background: rgba(255, 252, 248, 0.66);
  backdrop-filter: blur(20px) saturate(1.15);
  -webkit-backdrop-filter: blur(20px) saturate(1.15);
  border-bottom: 1px solid rgba(255, 255, 255, 0.55);
}

.main-content {
  flex: 1;
  min-height: 0;
  width: 100%;
  padding: 0 !important;
  overflow: hidden;
  box-sizing: border-box;

  :deep(> *) {
    height: 100%;
    min-height: 0;
    box-sizing: border-box;
  }
}
</style>
