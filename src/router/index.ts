import { createRouter, createWebHashHistory } from 'vue-router';
import root from './root';
import NProgress from 'nprogress';
import 'nprogress/nprogress.css';

NProgress.configure({ showSpinner: false });
import { isLogin, clearToken } from '@/utils/auth';
import { getSetupStatus } from '@/api/user/index';

const baseURL = '/';

const router = createRouter({
  history: createWebHashHistory(baseURL),
  routes: root,
});

let authKnown = false;
let authAvailable = false;
let needsSetup = false;
let authProbe: Promise<void> | null = null;

async function refreshAuthState() {
  if (authProbe) {
    return authProbe;
  }
  authProbe = (async () => {
    try {
      const res: any = await getSetupStatus();
      const data = res?.data ?? res;
      if (res && (res.result === true || data?.needsSetup === true || data?.needsSetup === false)) {
        authAvailable = true;
        needsSetup = Boolean(data?.needsSetup);
      } else {
        authAvailable = false;
      }
    } catch {
      // 登录接口尚未发布（旧包还在跑）时，不锁屏上的现有页面
      authAvailable = false;
    } finally {
      authKnown = true;
      authProbe = null;
    }
  })();
  return authProbe;
}

export function markNeedsSetup(value: boolean) {
  authAvailable = true;
  authKnown = true;
  needsSetup = value;
}

router.beforeEach(async (to, _from, next) => {
  NProgress.start();
  await refreshAuthState();
  const onLogin = to.path === '/login' || to.name === 'index';
  if (!authAvailable) {
    next();
    return;
  }
  if (needsSetup) {
    if (!onLogin) {
      next({ path: '/login', replace: true });
      return;
    }
    next();
    return;
  }
  if (!isLogin() && !onLogin) {
    next({ path: '/login', replace: true });
    return;
  }
  if (isLogin() && onLogin) {
    next({ path: '/home', replace: true });
    return;
  }
  next();
});

router.afterEach((_to) => {
  NProgress.done();
});

export { refreshAuthState, clearToken };
export default router;
