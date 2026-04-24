<template>
  <!-- 有子节点渲染这个 -->
  <el-sub-menu :index="fullPath" v-if="menu?.children && !menu?.meta?.hidden">
    <template #title>
      <span>{{ menu?.meta?.title }}</span>
    </template>
    <!-- 递归调用时传递当前路径作为父路径 -->
    <SubAside 
      v-for="item in menu.children" 
      :key="item.path" 
      :menu="item" 
      :isCollapse="isCollapse" 
      :parent-path="fullPath" 
    />
  </el-sub-menu>
  <!-- 没有子节点渲染这个 -->
  <el-menu-item v-else-if="!menu?.meta?.hidden" :index="fullPath">
    <span>{{ menu?.meta?.title }}</span>
  </el-menu-item>
</template>

<script lang="ts" setup>
import SubAside from './subAside.vue';
import { computed } from 'vue';

// 接收父组件传入的参数，并将其赋值给变量props
const props = defineProps({
  isCollapse: Boolean,
  menu: {
    type: Object,
    required: true
  },
  parentPath: {  // 新增：父路由的完整路径（如 "/home"）
    type: String,
    default: ''
  }
});

// 计算当前菜单的完整路径（父路径 + 子路径）
const fullPath = computed(() => {
  // 从props中获取必要的属性
  const { menu, parentPath } = props;
  const path = menu.path;
  
  // 处理根路径（如 "/login"、"/home" 不需要拼接）
  if (path.startsWith('/')) {
    return path;
  }
  // 拼接父路径和子路径（避免重复斜杠）
  return parentPath ? `${parentPath}/${path}` : `/${path}`;
});
</script>

<style scoped></style>
