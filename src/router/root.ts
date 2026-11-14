export default [
  {
    path: '/',
    meta: {
      hidden: true,
      title: 'root-redirect',
    },
    redirect: '/home',
  },
  {
    path: '/login',
    name: 'index',
    meta: {
      hidden: true,
      title: '登录',
    },
    component: () => import('@/views/login/index.vue'),
  },
  /** 独立首页：仅顶栏 + 大图，无左侧菜单 */
  {
    path: '/home',
    name: 'home-landing-root',
    meta: {
      hidden: true,
      title: '首页',
    },
    component: () => import('@/layouts/LandingLayout.vue'),
    children: [
      {
        path: '',
        name: 'home-landing',
        meta: {
          title: '首页',
        },
        component: () => import('@/views/home/landing.vue'),
      },
    ],
  },
  /** 全部功能：顶栏 + 左侧菜单 + 内容区 */
  {
    path: '/app',
    name: 'app-root',
    meta: {
      title: '全部功能',
    },
    component: () => import('@/views/home/index.vue'),
    redirect: '/app/okx-account',
    children: [
      {
        path: 'contain',
        name: 'contain',
        meta: {
          hidden: true,
          title: '测试',
        },
        component: () => import('@/views/home/contain/index.vue'),
      },
      {
        path: 'ball',
        name: 'ball',
        meta: {
          title: '足球',
        },
        component: () => import('@/views/home/ball/index.vue'),
      },
      {
        path: 'trade-record',
        name: 'trade-record',
        meta: {
          title: '交易记录',
        },
        component: () => import('@/views/home/trade-record/index.vue'),
      },
      {
        path: 'token-history',
        name: 'token-history',
        meta: {
          title: '模拟交易',
        },
        component: () => import('@/views/home/token-history/index.vue'),
      },
      {
        path: 'manual-trade-stats',
        name: 'manual-trade-stats',
        meta: {
          title: '模拟交易统计',
        },
        component: () => import('@/views/home/manual-trade-stats/index.vue'),
      },
      {
        path: 'trade-stats',
        name: 'trade-stats',
        meta: {
          title: '交易统计',
        },
        component: () => import('@/views/home/trade-stats/index.vue'),
      },
      {
        path: 'rally-stats',
        name: 'rally-stats',
        meta: {
          title: '拉升统计',
        },
        component: () => import('@/views/home/rally-stats/index.vue'),
      },
      {
        path: 'okx-account',
        name: 'okx-account',
        meta: {
          title: '实盘',
        },
        component: () => import('@/views/home/okx-account/index.vue'),
      },
      {
        path: 'local-paper',
        name: 'local-paper',
        meta: {
          title: '本地盘',
        },
        component: () => import('@/views/home/local-paper/index.vue'),
      },
      {
        path: 'okx-history-sync',
        name: 'okx-history-sync',
        meta: {
          title: 'K线拉取',
        },
        component: () => import('@/views/home/okx-history-sync/index.vue'),
      },
      {
        path: 'okx-history-sync/pull',
        meta: { hidden: true, title: 'K线拉取' },
        redirect: '/app/okx-history-sync',
      },
      {
        path: 'okx-history-sync/logs',
        meta: { hidden: true, title: 'K线拉取' },
        redirect: '/app/okx-history-sync',
      },
      {
        path: 'atr-compare',
        name: 'atr-compare',
        meta: {
          title: '回测对照',
        },
        component: () => import('@/views/home/atr-compare/index.vue'),
      },
    ],
  },
];
