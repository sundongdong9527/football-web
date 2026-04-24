<template>
  <div class="common-layout">
    <el-container>
       <LeftMenu />
      <el-container>
        <el-header> <Header /></el-header>
        <el-container class="main-content">
          <router-view />
        </el-container>
        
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

    .el-container {
      height: 100%;
    }

    .el-header {
      padding: 0;
    }
    .main-content{
      height: calc(100% - 60px);
      width: 100%;
      overflow: hidden;
    }
  }
</style>
