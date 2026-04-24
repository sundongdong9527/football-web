<template>
  <div class="app">
    <!-- 最新对局记录 -->
    <section class="latest-matches">
      <div class="container">
        <div class="title-panel">
          <h2 class="section-title">最新对局</h2>
          <el-button type="primary" @click="reload">重新载入</el-button>
        </div>
        
        <div class="match-list">
          <!-- 比赛卡片 -->
          <div v-for="(match, index) in latestMatches" :key="index" class="match-card">
            <div class="match-basic">
              <span class="match-name">{{ match.name }}</span>
              <span class="match-date">{{ match.dtime }}</span>
            </div>
            
            <div class="match-teams">
              <div class="team home">
                <span class="team-name">{{ match.homeTeam }}</span>
                <!-- <img :src="match.homeLogo" :alt="match.homeTeam" class="team-logo" /> -->
              </div>
              
              <div class="match-result">
                <span class="home-score">{{ match.win }}</span>
                <span class="home-score">{{match.draw}}</span>
                <span class="home-score">{{ match.loss }}</span>
              </div>
              
              <div class="team away">
                <!-- <img :src="match.awayLogo" :alt="match.guestTeam" class="team-logo" /> -->
                <span class="team-name">{{ match.guestTeam }}</span>
              </div>
            </div>
            
            <div class="match-actions">
              <button @click="viewHistory(match)" class="history-btn">
                查看历史对战
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 历史对战记录模态框 -->
    <el-dialog v-model="showHistoryModal" class="modal-overlay">
      <div class="modal-container">
        <div class="tabs">
          <div class="tab" @click="changeCard(0)" :class="{'active':cardIndex==0}">{{currentTeams.homeTeam}}</div>
          <div class="tab" @click="changeCard(1)" :class="{'active':cardIndex==1}">{{currentTeams.guestTeam}}</div>
          <div class="tab" @click="changeCard(2)" :class="{'active':cardIndex==2}">{{currentTeams.homeTeam +' VS '+currentTeams.guestTeam}}</div>
        </div>
        <el-card class="box-card" shadow="always" v-if="cardIndex==0">
          <div v-for="(item,index) in teamHistory" :key="index" class="text item">
            <label>{{item.dtime}}</label>
            <label>{{item.homeTeam}}</label>
            <label>{{item.guestTeam}}</label>
            <label>{{item.score}}</label>
          </div>
        </el-card>
        <el-card class="box-card" shadow="always" v-if="cardIndex==1">
          <div v-for="(item,index) in teamHistory2" :key="index" class="text item">
            <label>{{item.dtime}}</label>
            <label>{{item.homeTeam}}</label>
            <label>{{item.guestTeam}}</label>
            <label>{{item.score}}</label>
          </div>
        </el-card>
        <el-card class="box-card" shadow="always" v-if="cardIndex==2">
          <div v-for="(item,index) in teamHistory3" :key="index" class="text item">
            <label>{{item.dtime}}</label>
            <label>{{item.homeTeam}}</label>
            <label>{{item.guestTeam}}</label>
            <label>{{item.score}}</label>
          </div>
        </el-card>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import {post} from '@/utils/http/axios'

// 状态管理
const latestMatches = ref([
  {
    id: 1,
    name: '英超联赛',
    dtime: '2023-11-26',
    homeTeam: '曼城',
    homeLogo: 'https://picsum.photos/id/237/40/40',
    win: 3,
    guestTeam: '切尔西',
    awayLogo: 'https://picsum.photos/id/238/40/40',
    loss: 1
  },
  {
    id: 2,
    name: '欧冠联赛',
    dtime: '2023-11-25',
    homeTeam: '拜仁慕尼黑',
    homeLogo: 'https://picsum.photos/id/239/40/40',
    win: 2,
    guestTeam: '曼联',
    awayLogo: 'https://picsum.photos/id/240/40/40',
    loss: 1
  },
  {
    id: 3,
    name: '西甲联赛',
    dtime: '2023-11-25',
    homeTeam: '巴塞罗那',
    homeLogo: 'https://picsum.photos/id/241/40/40',
    win: 2,
    guestTeam: '皇家马德里',
    awayLogo: 'https://picsum.photos/id/242/40/40',
    loss: 2
  },
  {
    id: 4,
    name: '英超联赛',
    dtime: '2023-11-24',
    homeTeam: '利物浦',
    homeLogo: 'https://picsum.photos/id/243/40/40',
    win: 1,
    guestTeam: '阿森纳',
    awayLogo: 'https://picsum.photos/id/244/40/40',
    loss: 0
  }
]);

const showHistoryModal = ref(false);
const currentTeams = ref({ home: '', away: '' });
const teamHistory = ref([]);
const teamHistory1 = ref([]);
const teamHistory2 = ref([]);
const teamHistory3 = ref([]);
const cardIndex=ref(0);

// 查看两队历史对战记录
function viewHistory(match) {
  currentTeams.value=match;
  showHistoryModal.value = true;
  post({url:"/api/ball/history",data:match}).then((res)=>{
    teamHistory.value=res.data.list;
    teamHistory2.value=res.data.list2;
    teamHistory3.value=res.data.list3;
  })
}


onMounted(()=>{
  console.info(post)
  post({url:"/api/ball/balls",data:{"dtime":"2025-08-05"}}).then((res)=>{
    latestMatches.value=res.data;
  })
  
})

function reload(){
  post({url:"/api/ball/reload",data:{"dtime":"2025-08-05"}}).then((res)=>{
    if(res.data){
      ElMessage.success("重新载入成功！");
    }
  })
}
function changeCard(index){
  cardIndex.value=index;
}

</script>



<style lang="less" scoped>
@import '@/assets/styles/ball.less';
</style>