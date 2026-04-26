export default [
  {
    path: '/',
    meta: {
      hidden: true,
      title: 'root-redirect',
    },
    redirect: '/login',
  },
  {
    path: '/login',
    name: 'index',
    meta: {
      title: '首页',
    },
    component: () => import('@/views/login/index.vue'),
  },
  {
    path: '/home',
    name: '/home',
    meta: {
      title: '导航页',
    },
    component: () => import('@/views/home/index.vue'),
    redirect: '/home/contain',
    children: [
      {
        path: 'contain',
        name: 'contain',
        meta: {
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
        path: 'trade-stats',
        name: 'trade-stats',
        meta: {
          title: '交易统计',
        },
        component: () => import('@/views/home/trade-stats/index.vue'),
      },
    ],
  },
];
