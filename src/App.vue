<template>
  <el-config-provider :locale="elementLocaleZh">
    <router-view />
  </el-config-provider>
</template>
<script setup lang="ts">
// Element Plus 默认英文，需显式传 zh-cn 后日期/分页等才为中文
import zhCn from 'element-plus/es/locale/lang/zh-cn';

const elementLocaleZh = zhCn;
</script>

<style>
  html,
  body {
    height: 100%;
  }

  #app {
    font-family: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    color: var(--lp-ink, #3c322b);
    background-color: transparent;
    height: 100%;
  }
</style>
