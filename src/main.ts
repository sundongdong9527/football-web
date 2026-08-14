import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import App from './App.vue';
import router from './router';
import piniaStore from './store';

import '@/styles/index.less';
import '@/styles/reset.less';
import 'element-plus/es/components/message/style/css';
import 'element-plus/es/components/message-box/style/css';

import 'virtual:uno.css';

dayjs.locale('zh-cn');

//vue3的挂载方式
const app = createApp(App);

app.use(router);
app.use(piniaStore);

app.mount('#app');
