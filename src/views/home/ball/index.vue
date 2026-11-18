<template>
  <div class="ball-page lp-glass-page" v-loading="loading">
    <el-card shadow="never" class="ball-card">
      <template #header>
        <div class="ball-card__head">
          <div class="ball-card__titles">
            <span>足球赛程</span>
            <span class="ball-card__sub">竞彩欧赔 · 按开赛时间分为未开赛 / 已开赛</span>
          </div>
        </div>
      </template>

      <div class="ball-toolbar">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          value-format="YYYY-MM-DD"
          :clearable="true"
          size="default"
          class="ball-toolbar__range"
        />
        <el-input
          v-model="nameDraft"
          clearable
          size="default"
          placeholder="联赛 / 赛事"
          class="ball-toolbar__input"
          @keyup.enter="applyQuery"
        />
        <el-input
          v-model="teamDraft"
          clearable
          size="default"
          placeholder="主队 / 客队"
          class="ball-toolbar__input"
          @keyup.enter="applyQuery"
        />
        <div class="ball-toolbar__actions">
          <button type="button" class="lp-pill-btn" :disabled="loading" @click="applyQuery">查询</button>
          <button type="button" class="lp-pill-btn lp-pill-btn--ghost" :disabled="loading" @click="refreshList">
            刷新
          </button>
        </div>
      </div>

      <el-tabs v-model="kickoffTab" class="ball-kickoff-tabs" @tab-change="onKickoffTabChange">
        <el-tab-pane label="未开赛" name="upcoming" />
        <el-tab-pane label="已开赛" name="started" />
      </el-tabs>

      <div v-if="errorMessage" class="ball-banner ball-banner--error">{{ errorMessage }}</div>
      <div v-else-if="legacyHint" class="ball-banner">{{ legacyHint }}</div>

      <div class="ball-table-wrap">
        <el-table
          :key="'ball-table-' + kickoffTab"
          :data="matches"
          stripe
          class="ball-table"
          :empty-text="emptyText"
          style="width: 100%"
          :default-sort="tableSort"
        >
          <el-table-column prop="name" label="联赛 / 赛事" min-width="150" show-overflow-tooltip />
          <el-table-column prop="dtime" label="开赛时间" min-width="170" sortable>
            <template #default="{ row }">{{ formatTime(row.dtime) }}</template>
          </el-table-column>
          <el-table-column label="对阵" min-width="220">
            <template #default="{ row }">
              <span class="ball-vs">
                {{ row.homeTeam || '—' }}
                <em>VS</em>
                {{ row.guestTeam || '—' }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="竞彩欧赔" min-width="240">
            <template #default="{ row }">
              <div class="ball-odds">
                <span class="ball-odd">
                  <span class="ball-odd__label">胜</span>
                  {{ formatOdd(row.win) }}
                </span>
                <span class="ball-odd">
                  <span class="ball-odd__label">平</span>
                  {{ formatOdd(row.draw) }}
                </span>
                <span class="ball-odd">
                  <span class="ball-odd__label">负</span>
                  {{ formatOdd(row.loss) }}
                </span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="140" align="center" fixed="right">
            <template #default="{ row }">
              <button type="button" class="ball-link-btn" @click="viewHistory(row)">查看历史对战</button>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div class="hist-sync-pager ball-pager">
        <el-pagination
          v-model:current-page="page.current"
          v-model:page-size="page.size"
          :total="page.total"
          :page-sizes="[20, 50, 100, 200]"
          layout="total, sizes, prev, pager, next, jumper"
          background
          @current-change="fetchMatches"
          @size-change="onSizeChange"
        />
      </div>
    </el-card>

    <el-dialog
      v-model="showHistoryModal"
      :title="historyTitle"
      width="920px"
      align-center
      append-to-body
      class="lp-glass-dialog ball-history-dialog"
    >
      <div v-if="historyError" class="ball-banner ball-banner--error">{{ historyError }}</div>
      <div class="ball-vs-stats" v-loading="historyLoading">
        <div class="ball-vs-stats__side">
          <div class="ball-vs-stats__name">{{ homeFormStats.name }}</div>
          <div class="ball-vs-stats__rate">
            胜率 <strong>{{ homeFormStats.winRateText }}</strong>
          </div>
          <div class="ball-vs-stats__record">{{ homeFormStats.recordText }}</div>
          <div class="ball-form-curve" v-if="homeFormStats.recent.length">
            <div class="ball-form-curve__cap">近{{ homeFormStats.recent.length }}场胜负平</div>
            <svg
              class="ball-form-curve__svg"
              viewBox="0 0 240 64"
              role="img"
              :aria-label="homeFormStats.name + '最近胜负平曲线'"
            >
              <polyline
                :points="formPolyline(homeFormStats.recent)"
                fill="none"
                stroke="#3AAF9A"
                stroke-width="1.8"
                stroke-linejoin="round"
                stroke-linecap="round"
              />
              <circle
                v-for="(pt, i) in formPoints(homeFormStats.recent)"
                :key="'h-' + i"
                :cx="pt.x"
                :cy="pt.y"
                r="4.2"
                :fill="pt.color"
              >
                <title>{{ pt.title }}</title>
              </circle>
            </svg>
            <div class="ball-form-curve__marks">
              <span
                v-for="(pt, i) in homeFormStats.recent"
                :key="'hm-' + i"
                :class="'ball-form-mark ball-form-mark--' + pt.result"
                :title="formPointTitle(pt)"
              >{{ formLetter(pt.result) }}</span>
            </div>
          </div>
          <div v-else class="ball-form-curve ball-form-curve--empty">暂无已完赛记录</div>
        </div>
        <div class="ball-vs-stats__divider"><span>VS</span></div>
        <div class="ball-vs-stats__side">
          <div class="ball-vs-stats__name">{{ awayFormStats.name }}</div>
          <div class="ball-vs-stats__rate">
            胜率 <strong>{{ awayFormStats.winRateText }}</strong>
          </div>
          <div class="ball-vs-stats__record">{{ awayFormStats.recordText }}</div>
          <div class="ball-form-curve" v-if="awayFormStats.recent.length">
            <div class="ball-form-curve__cap">近{{ awayFormStats.recent.length }}场胜负平</div>
            <svg
              class="ball-form-curve__svg"
              viewBox="0 0 240 64"
              role="img"
              :aria-label="awayFormStats.name + '最近胜负平曲线'"
            >
              <polyline
                :points="formPolyline(awayFormStats.recent)"
                fill="none"
                stroke="#3AAF9A"
                stroke-width="1.8"
                stroke-linejoin="round"
                stroke-linecap="round"
              />
              <circle
                v-for="(pt, i) in formPoints(awayFormStats.recent)"
                :key="'a-' + i"
                :cx="pt.x"
                :cy="pt.y"
                r="4.2"
                :fill="pt.color"
              >
                <title>{{ pt.title }}</title>
              </circle>
            </svg>
            <div class="ball-form-curve__marks">
              <span
                v-for="(pt, i) in awayFormStats.recent"
                :key="'am-' + i"
                :class="'ball-form-mark ball-form-mark--' + pt.result"
                :title="formPointTitle(pt)"
              >{{ formLetter(pt.result) }}</span>
            </div>
          </div>
          <div v-else class="ball-form-curve ball-form-curve--empty">暂无已完赛记录</div>
        </div>
      </div>
      <el-tabs v-model="historyTab" v-loading="historyLoading">
        <el-tab-pane :label="homeTabLabel" name="home">
          <el-table
            :data="teamHistory"
            stripe
            max-height="480"
            class="ball-history-table"
            :empty-text="historyLoading ? '加载中…' : '暂无该队历史比赛'"
            style="width: 100%"
            :default-sort="{ prop: 'dtime', order: 'descending' }"
          >
            <el-table-column prop="dtime" label="时间" min-width="160" sortable>
              <template #default="{ row }">{{ formatTime(row.dtime) }}</template>
            </el-table-column>
            <el-table-column prop="name" label="赛事" min-width="120" show-overflow-tooltip />
            <el-table-column prop="homeTeam" label="主队" min-width="110" show-overflow-tooltip />
            <el-table-column prop="guestTeam" label="客队" min-width="110" show-overflow-tooltip />
            <el-table-column label="比分" width="90" align="center">
              <template #default="{ row }">{{ row.score || '—' }}</template>
            </el-table-column>
            <el-table-column label="半场" width="90" align="center">
              <template #default="{ row }">{{ halfTimeScore(row) }}</template>
            </el-table-column>
            <el-table-column label="胜 / 平 / 负" min-width="170" align="center">
              <template #default="{ row }">{{ formatOddsLine(row) }}</template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
        <el-tab-pane :label="awayTabLabel" name="away">
          <el-table
            :data="teamHistory2"
            stripe
            max-height="480"
            class="ball-history-table"
            :empty-text="historyLoading ? '加载中…' : '暂无该队历史比赛'"
            style="width: 100%"
            :default-sort="{ prop: 'dtime', order: 'descending' }"
          >
            <el-table-column prop="dtime" label="时间" min-width="160" sortable>
              <template #default="{ row }">{{ formatTime(row.dtime) }}</template>
            </el-table-column>
            <el-table-column prop="name" label="赛事" min-width="120" show-overflow-tooltip />
            <el-table-column prop="homeTeam" label="主队" min-width="110" show-overflow-tooltip />
            <el-table-column prop="guestTeam" label="客队" min-width="110" show-overflow-tooltip />
            <el-table-column label="比分" width="90" align="center">
              <template #default="{ row }">{{ row.score || '—' }}</template>
            </el-table-column>
            <el-table-column label="半场" width="90" align="center">
              <template #default="{ row }">{{ halfTimeScore(row) }}</template>
            </el-table-column>
            <el-table-column label="胜 / 平 / 负" min-width="170" align="center">
              <template #default="{ row }">{{ formatOddsLine(row) }}</template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
        <el-tab-pane :label="h2hTabLabel" name="h2h">
          <el-table
            :data="teamHistory3"
            stripe
            max-height="480"
            class="ball-history-table"
            :empty-text="historyLoading ? '加载中…' : '暂无双方交锋记录'"
            style="width: 100%"
            :default-sort="{ prop: 'dtime', order: 'descending' }"
          >
            <el-table-column prop="dtime" label="时间" min-width="160" sortable>
              <template #default="{ row }">{{ formatTime(row.dtime) }}</template>
            </el-table-column>
            <el-table-column prop="name" label="赛事" min-width="120" show-overflow-tooltip />
            <el-table-column prop="homeTeam" :label="currentTeams.homeTeam || '主队'" min-width="110" show-overflow-tooltip />
            <el-table-column prop="guestTeam" :label="currentTeams.guestTeam || '客队'" min-width="110" show-overflow-tooltip />
            <el-table-column label="比分" width="90" align="center">
              <template #default="{ row }">{{ row.score || '—' }}</template>
            </el-table-column>
            <el-table-column label="半场" width="90" align="center">
              <template #default="{ row }">{{ halfTimeScore(row) }}</template>
            </el-table-column>
            <el-table-column label="胜 / 平 / 负" min-width="170" align="center">
              <template #default="{ row }">{{ formatOddsLine(row) }}</template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs';
import { ElMessage } from 'element-plus';
import { computed, onMounted, reactive, ref } from 'vue';
import { post } from '@/utils/http/axios';

type MatchRow = {
  id?: string;
  name?: string;
  dtime?: string | number;
  homeTeam?: string;
  guestTeam?: string;
  win?: number | null;
  draw?: number | null;
  loss?: number | null;
  score?: string;
  socreHalf?: string;
  scoreHalf?: string;
};

type BallsResponse = {
  result?: boolean;
  data?: MatchRow[] | unknown;
  total?: number;
  msg?: string;
};

type HistoryResponse = {
  result?: boolean;
  data?: {
    list?: MatchRow[];
    list2?: MatchRow[];
    list3?: MatchRow[];
  };
  msg?: string;
};

const loading = ref(false);
const kickoffTab = ref<'upcoming' | 'started'>('upcoming');
const matches = ref<MatchRow[]>([]);
const dateRange = ref<[string, string] | ''>('');
const nameDraft = ref('');
const teamDraft = ref('');
const nameQuery = ref('');
const teamQuery = ref('');
const appliedRange = ref<[string, string] | ''>('');
const errorMessage = ref('');
const legacyHint = ref('');
const legacyApi = ref(false);

const page = reactive({
  current: 1,
  size: 20,
  total: 0,
});

const showHistoryModal = ref(false);
const historyLoading = ref(false);
const historyError = ref('');
const historyTab = ref('h2h');
const currentTeams = ref({ homeTeam: '', guestTeam: '' });
const teamHistory = ref<MatchRow[]>([]);
const teamHistory2 = ref<MatchRow[]>([]);
const teamHistory3 = ref<MatchRow[]>([]);

const homeTabLabel = computed(() => currentTeams.value.homeTeam || '主队');
const awayTabLabel = computed(() => currentTeams.value.guestTeam || '客队');
const h2hTabLabel = computed(() => {
  const home = currentTeams.value.homeTeam || '主队';
  const away = currentTeams.value.guestTeam || '客队';
  return `${home} VS ${away}`;
});
const historyTitle = computed(() => '历史对战');

const tableSort = computed(() =>
  ({ prop: 'dtime' as const, order: 'descending' as const }),
);

const emptyText = computed(() => {
  if (loading.value) return '加载中…';
  if (errorMessage.value) return '赛程加载失败';
  return kickoffTab.value === 'started' ? '暂无已开赛比赛' : '暂无未开赛比赛';
});

function formatTime(value: string | number | undefined) {
  if (value == null || value === '') return '—';
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format('YYYY-MM-DD HH:mm') : String(value);
}

function formatOdd(value: number | string | null | undefined) {
  if (value == null || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value);
  return num.toFixed(2);
}

function formatOddsLine(row: MatchRow) {
  return `胜 ${formatOdd(row.win)}  /  平 ${formatOdd(row.draw)}  /  负 ${formatOdd(row.loss)}`;
}

function halfTimeScore(row: MatchRow) {
  return row.socreHalf || row.scoreHalf || '—';
}

function normalizeTeamName(name?: string) {
  return (name || '').replace(/\s+/g, '').trim();
}

function sameTeam(a?: string, b?: string) {
  const left = normalizeTeamName(a);
  const right = normalizeTeamName(b);
  return !!left && !!right && left === right;
}

function swapScore(score?: string) {
  if (score == null || score === '') return score;
  const text = String(score).trim();
  if (text === '-') return text;
  const matched = text.match(/^(\d+)\s*[-:：]\s*(\d+)$/);
  if (!matched) return score;
  return `${matched[2]}-${matched[1]}`;
}

type FormResult = 'W' | 'D' | 'L';

type FormPoint = {
  result: FormResult;
  score: string;
  opponent: string;
  date: string;
};

type TeamFormStats = {
  name: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  winRateText: string;
  recordText: string;
  recent: FormPoint[];
};

const FORM_RECENT = 10;
const FORM_VIEW_W = 240;
const FORM_VIEW_H = 64;
const FORM_PAD_X = 14;
const FORM_PAD_Y = 12;
const FORM_COLOR: Record<FormResult, string> = {
  W: '#2E8F7C',
  D: '#C4933A',
  L: '#D36B5E',
};

function parseScore(score?: string): { home: number; away: number } | null {
  if (score == null || score === '') return null;
  const text = String(score).trim();
  if (!text || text === '-') return null;
  const matched = text.match(/^(\d+)\s*[-:：]\s*(\d+)$/);
  if (!matched) return null;
  return { home: Number(matched[1]), away: Number(matched[2]) };
}

function resultForTeam(row: MatchRow, team: string): FormResult | null {
  const score = parseScore(row.score);
  if (!score || !team) return null;
  const isHome = sameTeam(row.homeTeam, team);
  const isAway = sameTeam(row.guestTeam, team);
  if (!isHome && !isAway) return null;
  const gf = isHome ? score.home : score.away;
  const ga = isHome ? score.away : score.home;
  if (gf > ga) return 'W';
  if (gf < ga) return 'L';
  return 'D';
}

function emptyTeamStats(name: string): TeamFormStats {
  return {
    name: name || '—',
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    winRateText: '—',
    recordText: '暂无已完赛记录',
    recent: [],
  };
}

function buildTeamStats(rows: MatchRow[], team: string): TeamFormStats {
  if (!team) return emptyTeamStats(team);
  const finished: FormPoint[] = [];
  for (const row of sortByTimeDesc(rows)) {
    const result = resultForTeam(row, team);
    if (!result) continue;
    const opponent = sameTeam(row.homeTeam, team) ? row.guestTeam : row.homeTeam;
    finished.push({
      result,
      score: row.score ? String(row.score) : '',
      opponent: opponent || '—',
      date: formatTime(row.dtime),
    });
  }
  const wins = finished.filter((item) => item.result === 'W').length;
  const draws = finished.filter((item) => item.result === 'D').length;
  const losses = finished.filter((item) => item.result === 'L').length;
  const played = finished.length;
  return {
    name: team,
    played,
    wins,
    draws,
    losses,
    winRateText: played === 0 ? '—' : `${((wins / played) * 100).toFixed(1)}%`,
    recordText: played === 0 ? '暂无已完赛记录' : `${wins}胜 ${draws}平 ${losses}负 · 共${played}场`,
    recent: finished.slice(0, FORM_RECENT).reverse(),
  };
}

const homeFormStats = computed(() => buildTeamStats(teamHistory.value, currentTeams.value.homeTeam));
const awayFormStats = computed(() => buildTeamStats(teamHistory2.value, currentTeams.value.guestTeam));

function formLetter(result: FormResult) {
  if (result === 'W') return '胜';
  if (result === 'D') return '平';
  return '负';
}

function formPointTitle(pt: FormPoint) {
  const score = pt.score ? ` ${pt.score}` : '';
  return `${pt.date}  ${formLetter(pt.result)}${score}  vs ${pt.opponent}`;
}

function formCoords(recent: FormPoint[]) {
  const n = recent.length;
  const span = Math.max(n - 1, 1);
  return recent.map((pt, i) => {
    const x = n === 1 ? FORM_VIEW_W / 2 : FORM_PAD_X + (i * (FORM_VIEW_W - FORM_PAD_X * 2)) / span;
    const y = pt.result === 'W' ? FORM_PAD_Y : pt.result === 'D' ? FORM_VIEW_H / 2 : FORM_VIEW_H - FORM_PAD_Y;
    return { x, y, color: FORM_COLOR[pt.result], title: formPointTitle(pt) };
  });
}

function formPolyline(recent: FormPoint[]) {
  return formCoords(recent)
    .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(' ');
}

function formPoints(recent: FormPoint[]) {
  return formCoords(recent);
}

/** 把交锋记录统一成当前赛程的 A VS B：对调比分、半场，以及胜/负赔率。 */
function orientH2hRows(rows: MatchRow[], homeTeam: string, guestTeam: string): MatchRow[] {
  return rows.map((row) => {
    const alreadyOriented = sameTeam(row.homeTeam, homeTeam) && sameTeam(row.guestTeam, guestTeam);
    const reversed = sameTeam(row.homeTeam, guestTeam) && sameTeam(row.guestTeam, homeTeam);
    if (alreadyOriented) {
      return { ...row, homeTeam, guestTeam };
    }
    if (!reversed) {
      return row;
    }
    return {
      ...row,
      homeTeam,
      guestTeam,
      score: swapScore(row.score),
      socreHalf: swapScore(row.socreHalf),
      scoreHalf: swapScore(row.scoreHalf),
      win: row.loss,
      loss: row.win,
    };
  });
}

function asList(value: unknown): MatchRow[] {
  return Array.isArray(value) ? (value as MatchRow[]) : [];
}

function timeValue(value: string | number | undefined) {
  if (value == null || value === '') return 0;
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.valueOf() : 0;
}

function sortByTimeDesc(rows: MatchRow[]) {
  return rows.slice().sort((a, b) => timeValue(b.dtime) - timeValue(a.dtime));
}

function sortByTimeAsc(rows: MatchRow[]) {
  return rows.slice().sort((a, b) => timeValue(a.dtime) - timeValue(b.dtime));
}

function filterByKickoff(rows: MatchRow[]) {
  const now = Date.now();
  if (kickoffTab.value === 'started') {
    return sortByTimeDesc(rows.filter((row) => timeValue(row.dtime) > 0 && timeValue(row.dtime) < now));
  }
  return sortByTimeDesc(rows.filter((row) => timeValue(row.dtime) >= now));
}

function buildQueryPayload() {
  const payload: Record<string, string | number> = {
    page: page.current,
    current: page.current,
    size: page.size,
    pageSize: page.size,
  };
  const range = appliedRange.value;
  if (Array.isArray(range) && range.length === 2 && range[0] && range[1]) {
    payload.startDate = range[0];
    payload.endDate = range[1];
  }
  if (nameQuery.value.trim()) {
    payload.name = nameQuery.value.trim();
  }
  if (teamQuery.value.trim()) {
    payload.team = teamQuery.value.trim();
  }
  payload.kickoffTab = kickoffTab.value;
  return payload;
}

function interpretBallsResponse(res: BallsResponse | null | undefined) {
  const rows = asList(res?.data);
  const hasTotal = typeof res?.total === 'number';
  if (!hasTotal) {
    const hint = rows.length === 0
      ? '当前列表接口格式异常，已按时间倒序展示已返回的赛程。'
      : '当前列表接口格式异常，已按时间倒序展示已返回的赛程。';
    return { rows: filterByKickoff(rows), total: filterByKickoff(rows).length, legacy: true, hint };
  }
  return { rows, total: res?.total ?? 0, legacy: false, hint: '' };
}

async function fetchMatches() {
  loading.value = true;
  errorMessage.value = '';
  try {
    const res = await post<BallsResponse>({
      url: '/ball/balls',
      data: buildQueryPayload(),
    });
    const parsed = interpretBallsResponse(res);
    matches.value = parsed.rows;
    page.total = parsed.total;
    legacyApi.value = parsed.legacy;
    legacyHint.value = parsed.hint;
  } catch {
    matches.value = [];
    page.total = 0;
    legacyApi.value = false;
    legacyHint.value = '';
    errorMessage.value = '赛程加载失败，请稍后重试';
  } finally {
    loading.value = false;
  }
}

function applyQuery() {
  nameQuery.value = nameDraft.value;
  teamQuery.value = teamDraft.value;
  appliedRange.value = dateRange.value;
  if (page.current !== 1) {
    page.current = 1;
  }
  fetchMatches();
}

async function refreshList() {
  loading.value = true;
  errorMessage.value = '';
  try {
    const res = await post<BallsResponse>({
      url: '/ball/reload',
      data: {},
    });
    if (res && res.result === false) {
      ElMessage.warning(res.msg || '同步赛程失败，正在重新加载列表');
    } else {
      ElMessage.success('已同步最新赛程');
    }
  } catch {
    ElMessage.warning('同步赛程失败，正在重新加载列表');
  }
  await fetchMatches();
}

function onSizeChange() {
  page.current = 1;
  fetchMatches();
}

function onKickoffTabChange() {
  page.current = 1;
  fetchMatches();
}

async function viewHistory(match: MatchRow) {
  currentTeams.value = {
    homeTeam: match.homeTeam || '',
    guestTeam: match.guestTeam || '',
  };
  historyTab.value = 'h2h';
  teamHistory.value = [];
  teamHistory2.value = [];
  teamHistory3.value = [];
  historyError.value = '';
  showHistoryModal.value = true;
  if (!match.id) {
    historyError.value = '缺少比赛编号，无法查询历史对战';
    return;
  }
  historyLoading.value = true;
  try {
    const res = await post<HistoryResponse>({
      url: '/ball/history',
      data: { id: match.id },
    });
    const data = res?.data || {};
    teamHistory.value = sortByTimeDesc(asList(data.list));
    teamHistory2.value = sortByTimeDesc(asList(data.list2));
    teamHistory3.value = orientH2hRows(
      sortByTimeDesc(asList(data.list3)),
      currentTeams.value.homeTeam,
      currentTeams.value.guestTeam,
    );
    if (res && res.result === false) {
      historyError.value = res.msg || '历史对战查询失败';
    }
  } catch {
    historyError.value = '历史对战加载失败，请稍后重试';
    ElMessage.error('历史对战加载失败');
  } finally {
    historyLoading.value = false;
  }
}

onMounted(() => {
  fetchMatches();
});
</script>

<style lang="less" scoped>
@import '@/assets/styles/ball.less';
</style>

<style lang="less">
.ball-history-dialog {
  .ball-banner {
    margin-bottom: 12px;
  }

  .ball-history-table {
    width: 100% !important;
    --el-table-bg-color: transparent;
    --el-table-tr-bg-color: transparent;
    --el-table-header-bg-color: rgba(255, 252, 248, 0.55);
    --el-table-row-hover-bg-color: rgba(58, 175, 154, 0.10);
    --el-table-border-color: rgba(224, 200, 176, 0.28);
    background: transparent;
  }

  .ball-history-table .el-table__inner-wrapper,
  .ball-history-table .el-table__header-wrapper,
  .ball-history-table .el-table__body-wrapper,
  .ball-history-table table {
    background: transparent;
  }

  .ball-history-table th.el-table__cell {
    font-weight: 650;
    color: #3A2C24;
    background: transparent !important;
  }

  .ball-history-table td.el-table__cell {
    font-size: 12px;
    color: #5a4e45;
  }

  .ball-vs-stats {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    gap: 12px 10px;
    align-items: stretch;
    margin: 0 0 16px;
    padding: 14px 14px 12px;
    border-radius: 16px;
    background: rgba(255, 250, 245, 0.55);
    border: 1px solid rgba(255, 255, 255, 0.72);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.55);
  }

  .ball-vs-stats__side {
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  .ball-vs-stats__name {
    font-size: 15px;
    font-weight: 700;
    color: #3A2C24;
    line-height: 1.3;
  }

  .ball-vs-stats__rate {
    margin-top: 6px;
    font-size: 13px;
    color: #5a4e45;
  }

  .ball-vs-stats__rate strong {
    margin-left: 4px;
    font-size: 22px;
    font-weight: 750;
    font-variant-numeric: tabular-nums;
    color: #2E8F7C;
    letter-spacing: -0.02em;
  }

  .ball-vs-stats__record {
    margin-top: 2px;
    font-size: 12px;
    color: #8a7a70;
  }

  .ball-vs-stats__divider {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0 4px;
    color: #8a7a70;
  }

  .ball-vs-stats__divider span {
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
  }

  .ball-form-curve {
    width: 100%;
    margin-top: 10px;
  }

  .ball-form-curve__cap {
    font-size: 11px;
    font-weight: 650;
    color: #8a7a70;
    margin-bottom: 2px;
  }

  .ball-form-curve__svg {
    display: block;
    width: 100%;
    height: 58px;
  }

  .ball-form-curve__marks {
    display: flex;
    justify-content: space-between;
    gap: 2px;
    padding: 0 6px;
  }

  .ball-form-mark {
    flex: 1 1 0;
    min-width: 0;
    text-align: center;
    font-size: 11px;
    font-weight: 700;
    line-height: 1.2;
  }

  .ball-form-mark--W { color: #2E8F7C; }
  .ball-form-mark--D { color: #C4933A; }
  .ball-form-mark--L { color: #D36B5E; }

  .ball-form-curve--empty {
    margin-top: 16px;
    font-size: 12px;
    color: #8a7a70;
  }

  @media (max-width: 720px) {
    .ball-vs-stats {
      grid-template-columns: 1fr;
    }

    .ball-vs-stats__divider {
      padding: 2px 0;
    }
  }
}
</style>
