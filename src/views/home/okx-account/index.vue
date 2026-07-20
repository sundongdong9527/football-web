<template>
  <div class="okx-account-page" v-loading="loading">
    <el-card shadow="never" class="okx-account-toolbar">
      <div class="okx-account-toolbar__row">
        <div class="okx-account-toolbar__meta">
          <el-tag :type="overview.simulated ? 'warning' : 'danger'" effect="plain">
            {{ overview.simulated ? '模拟盘请求' : '实盘请求' }}
          </el-tag>
          <el-tag :type="overview.hasCredentials ? 'success' : 'info'" effect="plain">
            {{ overview.hasCredentials ? '已加载凭证' : '缺少凭证' }}
          </el-tag>
          <span class="okx-account-toolbar__hint">
            totalEq: {{ overview.totalEq ?? '—' }}
            <template v-if="overview.msg && overview.msg !== 'ok'">
              · {{ overview.msg }}
            </template>
          </span>
        </div>
        <el-button type="primary" :loading="loading" @click="loadOverview">刷新</el-button>
      </div>
    </el-card>

    <el-card shadow="never" class="okx-account-card">
      <template #header>
        <div class="okx-account-card__head">
          <span>账户余额</span>
          <el-tag size="small" :type="overview.balanceOk ? 'success' : 'danger'" effect="plain">
            {{ overview.balanceOk ? 'OK' : overview.balanceCode || '—' }}
          </el-tag>
        </div>
      </template>
      <el-table :data="overview.balances || []" stripe empty-text="暂无余额明细" max-height="320">
        <el-table-column prop="ccy" label="币种" width="100" />
        <el-table-column prop="eq" label="权益 eq" min-width="120" />
        <el-table-column prop="availBal" label="可用" min-width="120" />
        <el-table-column prop="cashBal" label="现金" min-width="120" />
        <el-table-column prop="frozenBal" label="冻结" min-width="100" />
        <el-table-column prop="upl" label="未实现盈亏" min-width="120" />
      </el-table>
    </el-card>

    <el-card shadow="never" class="okx-account-card">
      <template #header>
        <div class="okx-account-card__head">
          <span>交易所持仓（SWAP）</span>
          <el-tag size="small" :type="overview.positionsOk ? 'success' : 'danger'" effect="plain">
            {{ overview.positionsOk ? 'OK' : overview.positionsCode || '—' }}
          </el-tag>
        </div>
      </template>
      <el-table
        :data="overview.exchangePositions || []"
        stripe
        empty-text="交易所无持仓"
        max-height="360"
      >
        <el-table-column prop="instId" label="合约" min-width="150" show-overflow-tooltip />
        <el-table-column prop="posSide" label="方向" width="88" />
        <el-table-column prop="pos" label="仓位" width="100" />
        <el-table-column prop="avgPx" label="均价" min-width="110" />
        <el-table-column prop="markPx" label="标记价" min-width="110" />
        <el-table-column prop="upl" label="未实现盈亏" min-width="110" />
        <el-table-column prop="lever" label="杠杆" width="72" />
        <el-table-column prop="mgnMode" label="保证金" width="88" />
        <el-table-column prop="notionalUsd" label="名义USD" min-width="110" />
        <el-table-column prop="liqPx" label="强平价" min-width="110" />
      </el-table>
    </el-card>

    <el-card shadow="never" class="okx-account-card">
      <template #header>
        <div class="okx-account-card__head">
          <span>本地库 OPEN 订单</span>
          <span class="okx-account-card__sub">okx_paper_order.status=OPEN</span>
        </div>
      </template>
      <el-table
        :data="overview.localOpenOrders || []"
        stripe
        empty-text="本地无持仓单"
        max-height="360"
      >
        <el-table-column prop="tradeEnv" label="环境" width="88" />
        <el-table-column prop="type" label="策略" width="120" show-overflow-tooltip />
        <el-table-column prop="instId" label="合约" min-width="150" show-overflow-tooltip />
        <el-table-column prop="side" label="方向" width="80" />
        <el-table-column prop="openPrice" label="开仓价" min-width="110" />
        <el-table-column prop="size" label="数量" width="100" />
        <el-table-column prop="notional" label="名义" width="88" />
        <el-table-column prop="exchangeOrdId" label="交易所单号" min-width="140" show-overflow-tooltip />
        <el-table-column prop="openTime" label="开仓时间" min-width="160" show-overflow-tooltip />
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { post } from '@/utils/http/axios';

type AccountOverview = {
  ok?: boolean;
  msg?: string;
  simulated?: boolean;
  hasCredentials?: boolean;
  demoLiveEnabled?: boolean;
  totalEq?: string;
  balanceOk?: boolean;
  balanceCode?: string;
  positionsOk?: boolean;
  positionsCode?: string;
  balances?: Record<string, string>[];
  exchangePositions?: Record<string, string>[];
  localOpenOrders?: Record<string, unknown>[];
};

const loading = ref(false);
const overview = reactive<AccountOverview>({
  balances: [],
  exchangePositions: [],
  localOpenOrders: [],
});

async function loadOverview() {
  loading.value = true;
  try {
    const res = await post<{ data: AccountOverview }>({
      url: '/okx/okxAccountOverview',
      data: {},
    });
    const data = (res as any)?.data ?? {};
    Object.keys(overview).forEach((k) => delete (overview as any)[k]);
    Object.assign(overview, {
      balances: [],
      exchangePositions: [],
      localOpenOrders: [],
      ...data,
    });
    if (data.balanceOk === false && data.balanceMsg) {
      ElMessage.warning(`余额查询：${data.balanceMsg}`);
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '账户查询失败');
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  loadOverview();
});
</script>

<style scoped>
.okx-account-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  min-height: 100%;
  box-sizing: border-box;
}

.okx-account-toolbar__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.okx-account-toolbar__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.okx-account-toolbar__hint {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.okx-account-card__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.okx-account-card__sub {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: normal;
}
</style>
