/**
 * @name ConfigPagesPlugin
 * @description 动态生成路由
 */
import VueRouter from 'unplugin-vue-router/vite';

export const ConfigPagesPlugin = () => {
  return VueRouter({
    routesFolder: ['src/views'],
    dts: 'types/typed-router.d.ts',
    extensions: ['.page.vue', '.vue', '.md'],
    exclude: ['src/views/home/**', 'src/views/login/**'], // 排除手动路由
  });
};
