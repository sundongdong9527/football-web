import axios from 'axios';
import type {
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
  AxiosError,
  InternalAxiosRequestConfig,
} from 'axios';
import { ElMessage } from 'element-plus';
import { notifyAxiosError, showMessage } from './status';
import { getToken, clearToken } from '@/utils/auth';


declare module "axios" {
  interface AxiosRequestConfig {
    /** 调用方自己提示错误时，跳过拦截器的 ElMessage.error */
    skipErrorNotify?: boolean;
  }
}

/** 默认超时：后端未启动时尽快失败，避免页面一直 loading */
const DEFAULT_TIMEOUT_MS = 15_000;

const service: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_APP_API_BASEURL || '/api',
  timeout: DEFAULT_TIMEOUT_MS,
});

service.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getToken();
    if (token) {
      config.headers.authorization = `${token}`;
    }
    return config;
  },
  (error: AxiosError) => Promise.reject(error),
);

service.interceptors.response.use(
  (response: AxiosResponse) => {
    if (response.status >= 200 && response.status < 300) {
      return response;
    }
    const msg = showMessage(response.status);
    if (!(response.config as AxiosRequestConfig)?.skipErrorNotify) {
      ElMessage.error(msg);
    }
    return Promise.reject(new Error(msg));
  },
  (error: AxiosError) => {
    const status = error.response?.status;
    const url = String(error.config?.url || '');
    const isAuthApi =
      url.includes('/user/login') || url.includes('/user/setup') || url.includes('/user/setup-status');
    if (status === 401 && !isAuthApi) {
      clearToken();
      const hash = window.location.hash || '';
      if (!hash.includes('/login')) {
        window.location.hash = '#/login';
      }
    }
    const silent = Boolean((error.config as AxiosRequestConfig | undefined)?.skipErrorNotify);
    if (!silent) {
      notifyAxiosError(error);
    }
    return Promise.reject(error);
  },
);

const request = <T = unknown>(config: AxiosRequestConfig): Promise<T> =>
  service.request<unknown, AxiosResponse<T>>(config).then((res) => res.data);

export function get<T = unknown>(config: AxiosRequestConfig): Promise<T> {
  return request({ ...config, method: 'GET' });
}

export function post<T = unknown>(config: AxiosRequestConfig): Promise<T> {
  return request({ ...config, method: 'POST' });
}

export function put<T = unknown>(config: AxiosRequestConfig): Promise<T> {
  return request({ ...config, method: 'PUT' });
}

export function del<T = unknown>(config: AxiosRequestConfig): Promise<T> {
  return request({ ...config, method: 'DELETE' });
}

export default request;
