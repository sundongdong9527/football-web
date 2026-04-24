import { createRouter, createWebHashHistory } from 'vue-router';
import root from './root'; // 导入手动路由
import NProgress from 'nprogress';
import 'nprogress/nprogress.css';

const baseURL = import.meta.env.DEV ? '/' : import.meta.env.VITE_BASE_URL;

const router = createRouter({
  history: createWebHashHistory(baseURL),
  routes: root,
});

router.beforeEach(async (_to, _from, next) => {
  NProgress.start();
  next();
});

router.afterEach((_to) => {
  NProgress.done();
});

export default router;
