import { ElMessage } from 'element-plus';
import type { AxiosError } from 'axios';

export const showMessage = (status: number | string): string => {
  let message = '';
  switch (status) {
    case 400:
      message = '请求错误(400)';
      break;
    case 401:
      message = '未授权，请重新登录(401)';
      break;
    case 403:
      message = '拒绝访问(403)';
      break;
    case 404:
      message = '请求出错(404)';
      break;
    case 408:
      message = '请求超时(408)';
      break;
    case 500:
      message = '服务器错误(500)';
      break;
    case 501:
      message = '服务未实现(501)';
      break;
    case 502:
      message = '服务未启动或代理无法连接(502)';
      break;
    case 503:
      message = '服务不可用(503)';
      break;
    case 504:
      message = '网关超时(504)，请确认后端已启动';
      break;
    case 505:
      message = 'HTTP版本不受支持(505)';
      break;
    default:
      message = `连接出错(${status})`;
  }
  return `${message}，请检查网络或联系管理员`;
};

/** 将 axios 错误转为用户可读文案（后端未启动、超时、断网等） */
export function formatAxiosError(error: AxiosError<unknown>): string {
  if (error.code === 'ECONNABORTED') {
    return '请求超时，请确认后端服务已启动且网络正常';
  }
  if (error.code === 'ERR_NETWORK' || error.message === 'Network Error') {
    return '无法连接服务器，请确认后端服务已启动（如 localhost:9005）';
  }
  const status = error.response?.status;
  if (status != null) {
    return showMessage(status);
  }
  if (error.request) {
    return '服务器无响应，请确认后端服务已启动';
  }
  return error.message?.trim() || '网络请求失败';
}

export function notifyAxiosError(error: unknown): void {
  const msg =
    error && typeof error === 'object' && 'isAxiosError' in error && (error as AxiosError).isAxiosError
      ? formatAxiosError(error as AxiosError)
      : '网络请求失败';
  ElMessage.error(msg);
}
