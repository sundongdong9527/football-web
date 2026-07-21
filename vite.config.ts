import { UserConfig, ConfigEnv, loadEnv } from 'vite';
import { createVitePlugins } from './build/vite/plugins/index';
import { fileURLToPath, URL } from 'node:url';
import proxy from './build/vite/proxy';
import { wrapperEnv } from './build/utils';

// https://vitejs.dev/config/
export default ({ command, mode }: ConfigEnv): UserConfig => {
  const isBuild = command === 'build';
  const root = process.cwd();
  const env = loadEnv(mode, root);
  const viteEnv = wrapperEnv(env);

  return {
    // 统一使用根路径，确保打包后可直接从 / 访问
    base: '/',
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '#': fileURLToPath(new URL('./types', import.meta.url)),
      },

      extensions: ['.ts', '.js', '.mjs', '.mts'],
    },

    // plugins
    plugins: createVitePlugins(viteEnv, isBuild),

    // css
    css: {},

    // server
    server: {
      hmr: { overlay: false }, // 禁用或配置 HMR 连接 设置 server.hmr.overlay 为 false 可以禁用服务器错误遮罩层
      // 服务配置
      port: 3000, // 类型： number 指定服务器端口;
      open: false, // 类型： boolean | string在服务器启动时自动在浏览器中打开应用程序；
      cors: false, // 类型： boolean | CorsOptions 为开发服务器配置 CORS。默认启用并允许任何源
      host: '0.0.0.0', // IP配置，支持从IP启动
      proxy,
    },

    build: {
      target: 'es2020',
      sourcemap: false,
      // 跳过 gzip 体积计算，明显缩短 build 尾声耗时
      reportCompressedSize: false,
      chunkSizeWarningLimit: 1500,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('element-plus') || id.includes('@element-plus')) return 'element-plus';
            if (id.includes('echarts')) return 'echarts';
            if (id.includes('naive-ui')) return 'naive-ui';
            if (id.includes('vue') || id.includes('pinia') || id.includes('vue-router')) {
              return 'vue-vendor';
            }
          },
        },
      },
    },
  };
};
