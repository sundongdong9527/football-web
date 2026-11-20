<template>
  <div class="login-form-wrapper">
    <div class="login-brand">
      <span class="login-brand-mark" aria-hidden="true">⚽</span>
      <div class="login-brand-text">
        <div class="login-brand-name">Football Web</div>
        <div class="login-brand-sub">交易与数据工作台</div>
      </div>
    </div>
    <h1 class="login-form-title">{{ needsSetup ? '设置登录账号' : '登录' }}</h1>
    <p class="login-form-sub">
      <template v-if="authPending">正在检查登录状态…</template>
      <template v-else-if="!authAvailable">
        登录服务还没有启用。发布并重启服务后，请再打开本页设置用户名和密码。
      </template>
      <template v-else-if="needsSetup">
        第一次使用，请先设置用户名和密码。密码至少 8 位，由你自己输入，不会出现在别处。
      </template>
      <template v-else>请输入用户名和密码。</template>
    </p>
    <p v-if="errorMessage" class="login-form-error">{{ errorMessage }}</p>
    <el-form
      v-if="authAvailable"
      ref="formRef"
      :model="form"
      :rules="rules"
      class="login-form"
      @submit.prevent
    >
      <el-form-item prop="username">
        <el-input
          v-model="form.username"
          placeholder="用户名"
          maxlength="64"
          autocomplete="username"
          @keyup.enter="submit"
        />
      </el-form-item>
      <el-form-item prop="password">
        <el-input
          v-model="form.password"
          type="password"
          show-password
          :placeholder="needsSetup ? '密码（至少 8 位）' : '密码'"
          maxlength="128"
          :autocomplete="needsSetup ? 'new-password' : 'current-password'"
          @keyup.enter="submit"
        />
      </el-form-item>
      <el-form-item v-if="needsSetup" prop="confirm">
        <el-input
          v-model="form.confirm"
          type="password"
          show-password
          placeholder="再输入一次密码"
          maxlength="128"
          autocomplete="new-password"
          @keyup.enter="submit"
        />
      </el-form-item>
      <el-button type="primary" class="login-submit" :loading="submitting" native-type="button" @click="submit">
        {{ needsSetup ? '完成设置并进入' : '登录' }}
      </el-button>
    </el-form>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, reactive, ref } from 'vue';
import type { FormInstance, FormRules } from 'element-plus';
import { ElMessage } from 'element-plus';
import { useRouter } from 'vue-router';
import { useUserStore } from '@/store';
import { getSetupStatus } from '@/api/user/index';
import { markNeedsSetup } from '@/router/index';
import type { AxiosError } from 'axios';

const router = useRouter();
const userStore = useUserStore();
const formRef = ref<FormInstance>();
const submitting = ref(false);
const authPending = ref(true);
const authAvailable = ref(false);
const needsSetup = ref(false);
const errorMessage = ref('');

const form = reactive({
  username: '',
  password: '',
  confirm: '',
});

const rules = computed<FormRules>(() => {
  const base: FormRules = {
    username: [{ required: true, message: '请填写用户名', trigger: 'blur' }],
    password: [
      { required: true, message: '请填写密码', trigger: 'blur' },
      ...(needsSetup.value
        ? [{ min: 8, message: '密码至少 8 位', trigger: 'blur' }]
        : []),
    ],
  };
  if (needsSetup.value) {
    base.confirm = [
      { required: true, message: '请再输入一次密码', trigger: 'blur' },
      {
        validator: (_rule, value, callback) => {
          if (value !== form.password) {
            callback(new Error('两次输入的密码不一致'));
          } else {
            callback();
          }
        },
        trigger: 'blur',
      },
    ];
  }
  return base;
});

async function loadStatus() {
  authPending.value = true;
  errorMessage.value = '';
  try {
    const res: any = await getSetupStatus();
    const data = res?.data ?? res;
    if (res && (res.result === true || data?.needsSetup === true || data?.needsSetup === false)) {
      authAvailable.value = true;
      needsSetup.value = Boolean(data?.needsSetup);
      markNeedsSetup(needsSetup.value);
    } else {
      authAvailable.value = false;
    }
  } catch {
    authAvailable.value = false;
  } finally {
    authPending.value = false;
  }
}

function messageFromError(e: unknown): string {
  const ax = e as AxiosError<any>;
  const data = ax?.response?.data;
  if (data && typeof data === 'object' && data.msg) {
    return String(data.msg);
  }
  const anyErr = e as { authMsg?: string; message?: string };
  if (anyErr?.authMsg) {
    return String(anyErr.authMsg);
  }
  if (ax?.response?.status === 429) {
    return '尝试次数过多，请稍后再试';
  }
  return '提交失败，请稍后重试';
}

async function submit() {
  if (!formRef.value || submitting.value) return;
  errorMessage.value = '';
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;
  submitting.value = true;
  try {
    if (needsSetup.value) {
      await userStore.setup({ username: form.username.trim(), password: form.password });
      markNeedsSetup(false);
      needsSetup.value = false;
      ElMessage.success('账号已设置');
    } else {
      await userStore.login({ username: form.username.trim(), password: form.password });
      ElMessage.success('登录成功');
    }
    await router.push('/home');
  } catch (e) {
    errorMessage.value = messageFromError(e);
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  loadStatus();
});
</script>

<style lang="less" scoped>
.login-form-wrapper {
  width: 100%;
}

.login-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 0 22px;
}

.login-brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 16px;
  font-size: 22px;
  line-height: 1;
  background: rgba(58, 175, 154, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.7);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.7);
}

.login-brand-name {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--lp-ink, #3a2c24);
  line-height: 1.2;
}

.login-brand-sub {
  margin-top: 2px;
  font-size: 12px;
  font-weight: 500;
  color: var(--lp-muted, #8b6a55);
  line-height: 1.3;
}

.login-form-title {
  margin: 0;
  color: var(--lp-ink, #3a2c24);
  font-weight: 700;
  font-size: 30px;
  letter-spacing: -0.04em;
  line-height: 1.15;
}

.login-form-sub {
  margin: 10px 0 22px;
  color: var(--lp-muted, #8b6a55);
  font-size: 14px;
  line-height: 1.6;
}

.login-form-error {
  margin: -6px 0 16px;
  padding: 8px 12px;
  border-radius: 12px;
  background: rgba(238, 124, 104, 0.12);
  color: var(--okx-fall, #ee7c68);
  font-size: 13px;
  line-height: 1.45;
}

.login-form {
  :deep(.el-form-item) {
    margin-bottom: 16px;
  }

  :deep(.el-input__wrapper) {
    height: 48px;
    padding: 0 16px;
    border-radius: 16px;
    background-color: rgba(255, 255, 255, 0.28) !important;
    backdrop-filter: blur(14px) saturate(1.2);
    -webkit-backdrop-filter: blur(14px) saturate(1.2);
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.7) inset,
      0 0 0 1px rgba(224, 200, 176, 0.28) !important;
    transition:
      box-shadow 0.2s ease,
      background-color 0.2s ease;
  }

  :deep(.el-input__wrapper:hover) {
    background-color: rgba(255, 255, 255, 0.4) !important;
  }

  :deep(.el-input__wrapper.is-focus) {
    background-color: rgba(255, 255, 255, 0.48) !important;
    box-shadow:
      0 0 0 1px rgba(58, 175, 154, 0.85) inset,
      0 0 0 4px rgba(58, 175, 154, 0.16) !important;
  }

  :deep(.el-input__inner) {
    height: 48px;
    color: var(--lp-ink, #3a2c24);
    font-size: 15px;
  }

  :deep(.el-input__inner::placeholder) {
    color: #b09a8c;
  }
}

.login-submit {
  width: 100%;
  margin-top: 6px;
  height: 48px;
  border: 0;
  border-radius: 999px;
  font-size: 15px;
  font-weight: 650;
  letter-spacing: 0.02em;
  box-shadow: 0 10px 24px rgba(58, 175, 154, 0.28);
  --el-button-bg-color: #3aaf9a;
  --el-button-border-color: #3aaf9a;
  --el-button-hover-bg-color: #2e8f7c;
  --el-button-hover-border-color: #2e8f7c;
  --el-button-active-bg-color: #287a6b;
  --el-button-active-border-color: #287a6b;
}
</style>
