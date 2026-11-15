<template>
  <div class="left-menu">
    <el-menu
      :default-active="$route.path"
      class="el-menu-vertical-demo"
      :collapse="isCollapse"
      router
      background-color="transparent"
      text-color="#3A2C24"
      active-text-color="#3AAF9A"
    >
      <SubAside
        :is-collapse="isCollapse"
        v-for="item in navs"
        :key="item.path"
        :menu="item"
        :parent-path="'/app'"
      />
    </el-menu>
  </div>
</template>

<script lang="ts" setup>
import { ref, computed } from 'vue';
import * as router from '../../router/root';
import SubAside from './subAside.vue';
import { useAppStore } from '@/store/modules/app';

/** 直接展开「全部功能」/app 下的子菜单，不包一层需要再点开的分组。 */
const navs = computed(() => {
  const app = router.default.find((r: { path: string; children?: unknown[] }) => r.path === '/app');
  return app?.children ?? [];
});
const isCollapse = ref(false);

const appStore = useAppStore();
const theme = computed(() => appStore.theme);
void theme;
</script>

<style lang="less" scoped>
.el-menu-vertical-demo {
  height: 100%;
  overflow: auto;
  border-right: 0 !important;
  background: transparent !important;
}

.left-menu {
  width: 228px;
  height: auto;
  flex-shrink: 0;
  background: transparent;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  min-height: 0;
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
  background: rgba(255, 255, 255, 0.36) !important;
  color: #3A2C24;
}

.left-menu :deep(.el-menu-item.is-active) {
  background: rgba(58, 175, 154, 0.18) !important;
  color: #3AAF9A !important;
  font-weight: 650;
  box-shadow: 0 2px 8px rgba(90, 58, 36, 0.08);
}
</style>
