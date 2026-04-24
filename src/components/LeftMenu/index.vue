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
      <!-- 顶级菜单传递 parent-path 为空 -->
      <SubAside 
        :isCollapse="isCollapse" 
        v-for="item in navs" 
        :key="item.path" 
        :menu="item" 
        :parent-path="''"
      />
    </el-menu>
  </div>
</template>

<script lang="ts" setup>
  import { ref } from 'vue';
  import * as router from '../../router/root';
  import SubAside from './subAside.vue'; // 将子组件引入
  import { useAppStore } from '@/store/modules/app';

  const navs = router.default; // 过滤拿到数据
  const isCollapse = ref(false); // 是否收起，默认不收起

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
  }
  .left-menu{
    width: 180px;
    height: 100%;
  }
</style>
