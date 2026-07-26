import { API_BASE_URL, API_TARGET_URL } from '../constant';
import { ProxyOptions } from 'vite';

type ProxyTargetList = Record<string, ProxyOptions>;

const common: Pick<ProxyOptions, 'target' | 'changeOrigin'> = {
  target: API_TARGET_URL,
  changeOrigin: true,
};

const init: ProxyTargetList = {
  // CLOSED 全量对账：逐单请求 OKX，需数分钟
  [`${API_BASE_URL}/okx/okxReconcileClosed`]: {
    ...common,
    timeout: 600_000,
    proxyTimeout: 600_000,
  },
  [`${API_BASE_URL}/okx/okxReconcileClosedDemo`]: {
    ...common,
    timeout: 600_000,
    proxyTimeout: 600_000,
  },
  // 其余接口：后端未启动时尽快失败
  [API_BASE_URL]: {
    ...common,
    timeout: 15_000,
    proxyTimeout: 15_000,
  },
};

export default init;
