// 登录 / 首次设置账号
import { get, post } from '@/utils/http/axios';

export interface LoginData {
  username: string;
  password: string;
}

export interface SetupData {
  username: string;
  password: string;
}

export interface AuthTokenRes {
  token?: string;
  username?: string;
  result?: boolean;
  data?: AuthTokenRes;
  msg?: string;
}

function unwrapToken(res: AuthTokenRes | undefined): AuthTokenRes {
  if (!res) return {};
  if (res.token) return res;
  if (res.data && res.data.token) return res.data;
  return res;
}

const getSetupStatus = async () =>
  get<{ result?: boolean; data?: { needsSetup?: boolean } }>({
    url: '/user/setup-status',
    skipErrorNotify: true,
  });

const setupAccount = async (data: SetupData) =>
  post<AuthTokenRes>({ url: '/user/setup', data, skipErrorNotify: true });

const login = async (data: LoginData) =>
  post<AuthTokenRes>({ url: '/user/login', data, skipErrorNotify: true });

const logout = async () => post({ url: '/user/logout', skipErrorNotify: true });

const getUserProfile = async () => get({ url: '/user/profile', skipErrorNotify: true });

export { getSetupStatus, setupAccount, login, logout, getUserProfile, unwrapToken };
