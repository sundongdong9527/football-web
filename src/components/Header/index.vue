<template>
  <header class="app-header">
    <div class="app-header__inner">
      <router-link to="/home" class="app-header__brand">
        <span class="app-header__logo">⚽</span>
        <span class="app-header__title">Football Web</span>
        <span class="app-header__subtitle">交易与数据工作台</span>
      </router-link>

      <div class="app-header__right">
        <nav class="app-header__nav" aria-label="主导航">
          <router-link to="/home" class="app-header__link" :class="{ 'is-active': isHome }">首页</router-link>
          <router-link to="/app/contain" class="app-header__link" :class="{ 'is-active': isApp }">全部功能</router-link>
        </nav>
        <el-tooltip :content="theme === 'light' ? '切换深色' : '切换浅色'">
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
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import SvgIcon from '../SvgIcon/index.vue';
import { useDark, useToggle } from '@vueuse/core';
import { useAppStore } from '@/store';
import { Sunny, Moon } from '@element-plus/icons-vue';

const route = useRoute();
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
  box-sizing: border-box;
  background: #ffffff;
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
}

:global(html.dark) .app-header {
  background: #ffffff;
  border-bottom-color: rgba(15, 23, 42, 0.1);
}

.app-header__inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 0 20px;
  box-sizing: border-box;
}

.app-header__right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px 14px;
  margin-left: auto;
}

.app-header__brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  text-decoration: none;
  color: inherit;
}

.app-header__logo {
  font-size: 26px;
  line-height: 1;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.08));
}

.app-header__title {
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #0f172a;
}

:global(html.dark) .app-header__title {
  color: #f1f5f9;
}

.app-header__subtitle {
  display: none;
  font-size: 12px;
  font-weight: 500;
  color: #64748b;
  padding-left: 12px;
  margin-left: 12px;
  border-left: 1px solid #e2e8f0;
}

@media (min-width: 900px) {
  .app-header__subtitle {
    display: inline;
  }
}

:global(html.dark) .app-header__subtitle {
  color: #94a3b8;
  border-left-color: #334155;
}

.app-header__nav {
  display: flex;
  align-items: center;
  gap: 6px;
}

.app-header__link {
  padding: 8px 18px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 600;
  color: #475569;
  text-decoration: none;
  transition:
    color 0.2s,
    background 0.2s;
}

.app-header__link:hover {
  color: #0f766e;
  background: rgba(13, 148, 136, 0.08);
}

.app-header__link.is-active {
  color: #0d9488;
  background: rgba(13, 148, 136, 0.12);
}

:global(html.dark) .app-header__link {
  color: #cbd5e1;
}

:global(html.dark) .app-header__link:hover {
  color: #2dd4bf;
  background: rgba(45, 212, 191, 0.1);
}

:global(html.dark) .app-header__link.is-active {
  color: #5eead4;
  background: rgba(45, 212, 191, 0.15);
}

.app-header__theme-btn {
  border-radius: 50%;
  flex-shrink: 0;
}

.app-header__github {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 10px;
  color: #64748b;
  transition:
    color 0.2s,
    background 0.2s;
}

.app-header__github:hover {
  color: #0f172a;
  background: rgba(15, 23, 42, 0.06);
}

:global(html.dark) .app-header__github {
  color: #94a3b8;
}

:global(html.dark) .app-header__github:hover {
  color: #f1f5f9;
  background: rgba(255, 255, 255, 0.08);
}
</style>
