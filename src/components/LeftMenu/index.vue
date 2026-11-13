<template>
  <div class="left-menu">
    <el-menu
      :default-active="$route.path"
      class="el-menu-vertical-demo"
      :collapse="isCollapse"
      @open="handleOpen"
      @close="handleClose"
      router
      background-color="transparent"
      text-color="#3A2C24"
      active-text-color="#F07D58"
    >
      <SubAside
        :is-collapse="isCollapse"
        v-for="item in navs"
        :key="item.path"
        :menu="item"
        :parent-path="''"
      />
    </el-menu>
  </div>
</template>

<script lang="ts" setup>
import { ref, computed } from 'vue';
import * as router from '../../router/root';
import SubAside from './subAside.vue';
import { useAppStore } from '@/store/modules/app';

  /** 仅展示「全部功能」/app 下子菜单，不包含独立首页 /home */
  const navs = computed(() => router.default.filter((r: { path: string }) => r.path === '/app'));
const isCollapse = ref(false);

const appStore = useAppStore();
const theme = computed(() => {
  return appStore.theme;
});

const handleOpen = (key: string, keyPath: string[]) => {
  console.log(key, keyPath);
};
const handleClose = (key: string, keyPath: string[]) => {
  console.log(key, keyPath);
};
</script>

<style lang="less" scoped>
.el-menu-vertical-demo {
  height: 100%;
  border-right: 0 !important;
  background: transparent !important;
}

.left-menu {
  width: 200px;
  height: 100%;
  flex-shrink: 0;
  background: rgba(255, 252, 248, 0.62);
  backdrop-filter: blur(22px) saturate(1.2);
  -webkit-backdrop-filter: blur(22px) saturate(1.2);
  border-right: 1px solid rgba(255, 255, 255, 0.55);
  box-sizing: border-box;
}

.left-menu :deep(.el-menu) {
  background: transparent !important;
  border-right: none !important;
}

.left-menu :deep(.el-menu-item),
.left-menu :deep(.el-sub-menu__title) {
  margin: 4px 10px;
  border-radius: 999px;
  height: 42px;
  line-height: 42px;
  color: #5a4e45;
}

.left-menu :deep(.el-menu-item:hover),
.left-menu :deep(.el-sub-menu__title:hover) {
  background: rgba(255, 255, 255, 0.45) !important;
  color: #3A2C24;
}

.left-menu :deep(.el-menu-item.is-active) {
  background: rgba(255, 255, 255, 0.78) !important;
  color: #F07D58 !important;
  font-weight: 650;
  box-shadow: 0 2px 8px rgba(90, 58, 36, 0.08);
}
</style>
