<template>
  <div class="user-list-container">
    <el-card shadow="always" class="page-card">
      <template #header>
        <div class="card-header">
          <h2>用户管理</h2>
          <p>展示、查询和管理系统用户信息</p>
        </div>
      </template>

      <!-- 查询表单 -->
      <el-form :inline="true" :model="searchForm" class="search-form" label-width="80px">
        <el-form-item label="用户名">
          <el-input 
            v-model="searchForm.username" 
            placeholder="请输入用户名" 
            clearable
            style="width: 200px"
          />
        </el-form-item>
        
        <el-form-item label="状态">
          <el-select 
            v-model="searchForm.status" 
            placeholder="请选择状态" 
            clearable
            style="width: 200px"
          >
            <el-option label="启用" value="active" />
            <el-option label="禁用" value="inactive" />
          </el-select>
        </el-form-item>
        
        <el-form-item label="注册日期">
          <el-date-picker
            v-model="searchForm.registerDate"
            type="date"
            placeholder="选择注册日期"
            clearable
          />
        </el-form-item>
        
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="resetForm">重置</el-button>
        </el-form-item>
      </el-form>
      
      <!-- 数据表格 -->
      <el-table 
        :data="filteredUserData" 
        border 
        stripe 
        style="width: 100%; margin-top: 16px"
        v-loading="loading"
      >
        <el-table-column type="index" label="序号" width="80" />
        <el-table-column prop="username" label="用户名" width="150" />
        <el-table-column prop="name" label="姓名" width="120" />
        <el-table-column prop="email" label="邮箱" />
        <el-table-column prop="role" label="角色" width="120">
          <template #default="scope">
            <el-tag :type="scope.row.role === 'admin' ? 'danger' : 'success'">
              {{ scope.row.role === 'admin' ? '管理员' : '普通用户' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="120">
          <template #default="scope">
            <el-switch 
              v-model="scope.row.status" 
              :active-value="'active'" 
              :inactive-value="'inactive'"
              :active-text="scope.row.status === 'active' ? '启用' : '禁用'"
              disabled
            />
          </template>
        </el-table-column>
        <el-table-column prop="registerDate" label="注册日期" width="160" />
        <el-table-column label="操作" width="180">
          <template #default="scope">
            <el-button size="small" type="primary" @click="handleEdit(scope.row)">编辑</el-button>
            <el-button 
              size="small" 
              type="danger" 
              @click="handleDelete(scope.row)"
              :disabled="scope.row.role === 'admin'"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      
      <!-- 分页控件 -->
      <div class="pagination-container">
        <el-pagination
          @size-change="handleSizeChange"
          @current-change="handleCurrentChange"
          :current-page="pagination.currentPage"
          :page-sizes="[10, 20, 50, 100]"
          :page-size="pagination.pageSize"
          layout="total, sizes, prev, pager, next, jumper"
          :total="filteredUserData.length"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';

// 搜索表单数据
const searchForm = ref({
  username: '',
  status: '',
  registerDate: undefined as Date | undefined
});

// 分页配置
const pagination = ref({
  currentPage: 1,
  pageSize: 10,
  total: 0
});

// 加载状态
const loading = ref(false);

// 模拟用户数据
const userData = ref([
  {
    id: 1,
    username: 'admin',
    name: '系统管理员',
    email: 'admin@example.com',
    role: 'admin',
    status: 'active',
    registerDate: '2023-01-15'
  },
  {
    id: 2,
    username: 'user01',
    name: '张三',
    email: 'zhangsan@example.com',
    role: 'user',
    status: 'active',
    registerDate: '2023-02-20'
  },
  {
    id: 3,
    username: 'user02',
    name: '李四',
    email: 'lisi@example.com',
    role: 'user',
    status: 'inactive',
    registerDate: '2023-03-05'
  },
  {
    id: 4,
    username: 'user03',
    name: '王五',
    email: 'wangwu@example.com',
    role: 'user',
    status: 'active',
    registerDate: '2023-03-18'
  },
  {
    id: 5,
    username: 'user04',
    name: '赵六',
    email: 'zhaoliu@example.com',
    role: 'user',
    status: 'active',
    registerDate: '2023-04-02'
  },
  {
    id: 6,
    username: 'user05',
    name: '孙七',
    email: 'sunqi@example.com',
    role: 'user',
    status: 'inactive',
    registerDate: '2023-04-25'
  },
  {
    id: 7,
    username: 'user06',
    name: '周八',
    email: 'zhouba@example.com',
    role: 'user',
    status: 'active',
    registerDate: '2023-05-10'
  },
  {
    id: 8,
    username: 'user07',
    name: '吴九',
    email: 'wujiu@example.com',
    role: 'user',
    status: 'active',
    registerDate: '2023-05-22'
  },
  {
    id: 9,
    username: 'user08',
    name: '郑十',
    email: 'zhengshi@example.com',
    role: 'user',
    status: 'inactive',
    registerDate: '2023-06-08'
  },
  {
    id: 10,
    username: 'user09',
    name: '钱十一',
    email: 'qianshiyi@example.com',
    role: 'user',
    status: 'active',
    registerDate: '2023-06-15'
  },
  {
    id: 11,
    username: 'user10',
    name: '孙十二',
    email: 'sunshener@example.com',
    role: 'user',
    status: 'active',
    registerDate: '2023-07-01'
  },
  {
    id: 12,
    username: 'user11',
    name: '李十三',
    email: 'lishisan@example.com',
    role: 'user',
    status: 'inactive',
    registerDate: '2023-07-12'
  }
]);

// 根据搜索条件过滤数据
const filteredUserData = computed(() => {
  return userData.value.filter(user => {
    // 用户名过滤
    if (searchForm.value.username && 
        !user.username.includes(searchForm.value.username)) {
      return false;
    }
    
    // 状态过滤
    if (searchForm.value.status && user.status !== searchForm.value.status) {
      return false;
    }
    
    // 注册日期过滤
    if (searchForm.value.registerDate) {
      const formDate = searchForm.value.registerDate.toISOString().split('T')[0];
      if (user.registerDate !== formDate) {
        return false;
      }
    }
    
    return true;
  }).slice(
    (pagination.value.currentPage - 1) * pagination.value.pageSize,
    pagination.value.currentPage * pagination.value.pageSize
  );
});

// 总条数计算
const totalCount = computed(() => {
  return userData.value.filter(user => {
    if (searchForm.value.username && 
        !user.username.includes(searchForm.value.username)) {
      return false;
    }
    if (searchForm.value.status && user.status !== searchForm.value.status) {
      return false;
    }
    if (searchForm.value.registerDate) {
      const formDate = searchForm.value.registerDate.toISOString().split('T')[0];
      if (user.registerDate !== formDate) {
        return false;
      }
    }
    return true;
  }).length;
});

// 监听总条数变化
watchEffect(() => {
  pagination.value.total = totalCount.value;
});

// 搜索处理
const handleSearch = () => {
  loading.value = true;
  // 模拟网络请求延迟
  setTimeout(() => {
    pagination.value.currentPage = 1; // 重置到第一页
    loading.value = false;
  }, 500);
};

// 重置表单
const resetForm = () => {
  searchForm.value = {
    username: '',
    status: '',
    registerDate: undefined
  };
  pagination.value.currentPage = 1;
  pagination.value.pageSize = 10;
};

// 分页大小变化
const handleSizeChange = (val: number) => {
  pagination.value.pageSize = val;
  pagination.value.currentPage = 1; // 重置到第一页
};

// 当前页变化
const handleCurrentChange = (val: number) => {
  pagination.value.currentPage = val;
  // 滚动到表格顶部
  document.querySelector('.el-table')?.scrollIntoView({ behavior: 'smooth' });
};

// 编辑用户
const handleEdit = (row: any) => {
  ElMessage.info(`编辑用户: ${row.username}`);
  // 实际项目中这里会打开编辑对话框
};

// 删除用户
const handleDelete = (row: any) => {
  ElMessage.success(`删除用户: ${row.username}`);
  // 实际项目中这里会显示确认对话框并执行删除操作
};

// 页面加载时执行
onMounted(() => {
  pagination.value.total = userData.value.length;
});
</script>

<style scoped>
.user-list-container {
  padding: 20px;
  background-color: transparent;
  width: 100%;
  height: 100%;
  overflow-y: auto;
}

.page-card {
  max-width: 1200px;
  margin: 0 auto;
}

.card-header {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.search-form {
  margin-top: 16px;
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: flex-end;
}

.pagination-container {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
}
</style>
