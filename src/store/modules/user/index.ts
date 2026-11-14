import { defineStore } from 'pinia';
import {
  login as userLogin,
  logout as userLogout,
  getUserProfile,
  setupAccount,
  unwrapToken,
  LoginData,
  SetupData,
} from '@/api/user/index';
import { setToken, clearToken } from '@/utils/auth';
import { UserState } from './types';

export const useUserStore = defineStore('user', {
  state: (): UserState => ({
    user_name: undefined,
    avatar: undefined,
    organization: undefined,
    location: undefined,
    email: undefined,
    blogJuejin: undefined,
    blogZhihu: undefined,
    blogGithub: undefined,
    profileBio: undefined,
    devLanguages: undefined,
    role: '',
  }),
  getters: {
    userProfile(state: UserState): UserState {
      return { ...state };
    },
  },
  actions: {
    setInfo(partial: Partial<UserState>) {
      this.$patch(partial);
    },
    resetInfo() {
      this.$reset();
    },
    async info() {
      try {
        const result: any = await getUserProfile();
        const data = result?.data ?? result;
        if (data) {
          this.setInfo({
            user_name: data.user_name || data.username,
          });
        }
      } catch {
        // 资料接口失败不影响已登录状态
      }
    },
    applyAuthResult(result: any) {
      if (result && result.result === false) {
        const err: any = new Error(result.msg || '登录失败');
        err.authMsg = result.msg;
        throw err;
      }
      const payload = unwrapToken(result);
      const token = payload?.token;
      if (!token) {
        const err: any = new Error(result?.msg || '登录失败');
        err.authMsg = result?.msg;
        throw err;
      }
      setToken(token);
      if (payload.username) {
        this.setInfo({ user_name: payload.username });
      }
      return payload;
    },
    async login(loginForm: LoginData) {
      const result = await userLogin(loginForm);
      return this.applyAuthResult(result);
    },
    async setup(form: SetupData) {
      const result = await setupAccount(form);
      return this.applyAuthResult(result);
    },
    async logout() {
      try {
        await userLogout();
      } catch {
        // ignore
      }
      this.resetInfo();
      clearToken();
    },
  },
});
