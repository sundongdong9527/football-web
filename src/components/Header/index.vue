<template>
  <header class="app-header">
    <div class="app-header__inner">
      <div class="app-header__cluster">
        <router-link to="/home" class="app-header__brand">
          <span class="app-header__logo">⚽</span>
          <OverflowTip content="Football Web">
            <span class="app-header__title">Football Web</span>
          </OverflowTip>
          <OverflowTip content="交易与数据工作台">
            <span class="app-header__subtitle">交易与数据工作台</span>
          </OverflowTip>
        </router-link>
        <nav class="app-header__nav" aria-label="主导航">
          <OverflowTip content="首页">
            <router-link to="/home" class="app-header__link" :class="{ 'is-active': isHome }">首页</router-link>
          </OverflowTip>
          <OverflowTip content="全部功能">
            <router-link to="/app/okx-account" class="app-header__link" :class="{ 'is-active': isApp }">全部功能</router-link>
          </OverflowTip>
        </nav>
      </div>

      <div class="app-header__right">
        <el-tooltip
          :content="theme === 'light' ? '切换深色' : '切换浅色'"
          placement="top"
          effect="light"
          teleported
          popper-class="lp-overflow-tooltip"
        >
          <el-button
            class="app-header__theme-btn"
            type="info"
            plain
            :icon="theme === 'dark' ? Sunny : Moon"
            circle
            size="small"
            @click="toggleTheme()"
          />
        </el-tooltip>
        <span class="app-header__route-spin" :class="{ 'is-on': routeLoading }" aria-hidden="true">
          <span class="app-header__route-spin-icon"></span>
        </span>
        <a
          href="https://github.com/MaleWeb/football-web"
          target="_blank"
          rel="noopener noreferrer"
          class="app-header__github"
          aria-label="GitHub"
        >
          <SvgIcon name="svg-github" size="small" color="currentColor" />
        </a>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import SvgIcon from '../SvgIcon/index.vue';
import OverflowTip from '@/components/OverflowTip/index.vue';
import { useDark, useToggle } from '@vueuse/core';
import { useAppStore } from '@/store';
import { Sunny, Moon } from '@element-plus/icons-vue';

const route = useRoute();
const router = useRouter();
const routeLoading = ref(false);
const stopBefore = router.beforeEach(() => {
  routeLoading.value = true;
});
const stopAfter = router.afterEach(() => {
  routeLoading.value = false;
});
const stopError = router.onError(() => {
  routeLoading.value = false;
});
onBeforeUnmount(() => {
  stopBefore();
  stopAfter();
  stopError();
});
const appStore = useAppStore();
const theme = computed(() => appStore.theme);

const isHome = computed(() => {
  const p = route.path;
  return p === '/home' || p === '/home/';
});

const isApp = computed(() => route.path.startsWith('/app'));

const isDark = useDark({
  selector: 'body',
  onChanged(dark: boolean) {
    appStore.toggleTheme(dark);
  },
});
const toggleTheme = useToggle(isDark);
</script>

<style lang="less" scoped>
.app-header {
  flex-shrink: 0;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  box-sizing: border-box;
  background: transparent;
  border-bottom: 0;
}

.app-header__inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  padding: 0 20px;
  box-sizing: border-box;
}

.app-header__cluster {
  display: flex;
  align-items: center;
  gap: 16px;
  flex: 1 1 auto;
  min-width: 0;
  height: 100%;
}

.app-header__nav {
  margin-left: auto;
}

.app-header__right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: nowrap;
  gap: 10px 14px;
  margin-left: auto;
  min-width: 0;
}

.app-header__brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 1 auto;
  min-width: 0;
  text-decoration: none;
  color: inherit;
}

.app-header__logo {
  font-size: 26px;
  line-height: 1;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.08));
}

.app-header__title {
  display: block;
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: #3A2C24;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:global(html.dark) .app-header__title {
  color: #3A2C24;
}

.app-header__brand :deep(.lp-overflow-tip),
.app-header__nav :deep(.lp-overflow-tip) {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  height: 100%;
}

.app-header__subtitle {
  display: none;
  font-size: 12px;
  font-weight: 500;
  color: #8B6A55;
  padding-left: 12px;
  margin-left: 12px;
  border-left: 1px solid rgba(224, 200, 176, 0.55);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.2;
}

@media (min-width: 900px) {
  .app-header__subtitle {
    display: inline-block;
  }
}

:global(html.dark) .app-header__subtitle {
  color: #8B6A55;
  border-left-color: rgba(224, 200, 176, 0.55);
}

.app-header__nav {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.app-header__link {
  display: block;
  max-width: 100%;
  padding: 8px 18px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 600;
  color: #8B6A55;
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition:
    color 0.2s,
    background 0.2s;
}

.app-header__link:hover {
  color: #3A2C24;
  background: rgba(255, 255, 255, 0.72);
}

.app-header__link.is-active {
  color: #2e8f7c;
  background: rgba(58, 175, 154, 0.16);
  box-shadow: 0 2px 8px rgba(90, 58, 36, 0.08);
}

:global(html.dark) .app-header__link {
  color: #8B6A55;
}

:global(html.dark) .app-header__link:hover {
  color: #3A2C24;
  background: rgba(255, 255, 255, 0.72);
}

:global(html.dark) .app-header__link.is-active {
  color: #3A2C24;
  background: rgba(255, 255, 255, 0.72);
}

.app-header__theme-btn {
  border-radius: 50%;
  flex-shrink: 0;
}

.app-header__route-spin {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  margin-left: 8px;
  margin-right: 10px;
  flex-shrink: 0;
  visibility: hidden;
}

.app-header__route-spin.is-on {
  visibility: visible;
}

.app-header__route-spin-icon {
  width: 16px;
  height: 16px;
  box-sizing: border-box;
  border: solid 2px transparent;
  border-top-color: #3AAF9A;
  border-left-color: #3AAF9A;
  border-radius: 50%;
  animation: app-header-route-spin 0.6s linear infinite;
}

@keyframes app-header-route-spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

.app-header__github {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 10px;
  color: #8B6A55;
  transition:
    color 0.2s,
    background 0.2s;
}

.app-header__github:hover {
  color: #3A2C24;
  background: rgba(255, 255, 255, 0.72);
}

:global(html.dark) .app-header__github {
  color: #8B6A55;
}

:global(html.dark) .app-header__github:hover {
  color: #3A2C24;
  background: rgba(255, 255, 255, 0.72);
}
</style>
