<template>
  <div class="left-menu">
    <el-menu
      :default-active="$route.path"
      class="el-menu-vertical-demo"
      :collapse="isCollapse"
      @open="handleOpen"
      @close="handleClose"
      router
      :background-color="theme === 'dark' ? 'black' : 'white'"
      :text-color="theme === 'dark' ? 'white' : 'black'"
      active-text-color="#ffd04b"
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
  border-right: solid 1px var(--el-menu-border-color);
}

.left-menu {
  width: 180px;
  height: 100%;
  flex-shrink: 0;
  background: var(--el-bg-color);
}
</style>
