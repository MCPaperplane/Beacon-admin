import { createRouter, createWebHistory } from 'vue-router'
import { TOKEN_KEY } from './api'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: () => import('./views/Login.vue') },
    {
      path: '/',
      component: () => import('./layouts/AdminLayout.vue'),
      redirect: '/dashboard',
      children: [
        { path: 'dashboard', name: 'dashboard', component: () => import('./views/Dashboard.vue'), meta: { title: '数据看板' } },
        { path: 'password', name: 'password', component: () => import('./views/Password.vue'), meta: { title: '修改密码' } },
        { path: 'users', name: 'users', component: () => import('./views/Users.vue'), meta: { title: '用户管理' } },
        { path: 'questions', name: 'questions', component: () => import('./views/Questions.vue'), meta: { title: '题库管理' } },
        { path: 'question-reports', name: 'question-reports', component: () => import('./views/QuestionReports.vue'), meta: { title: '题目报错' } },
        { path: 'user-questions', name: 'user-questions', component: () => import('./views/UserQuestions.vue'), meta: { title: '用户题目审核' } },
        { path: 'user-solutions', name: 'user-solutions', component: () => import('./views/UserSolutions.vue'), meta: { title: '用户题解审核' } },
        { path: 'feedbacks', name: 'feedbacks', component: () => import('./views/Feedbacks.vue'), meta: { title: '用户反馈' } },
        { path: 'tags', name: 'tags', component: () => import('./views/Tags.vue'), meta: { title: '标签配置' } },
        { path: 'membership/plans', name: 'plans', component: () => import('./views/MembershipPlans.vue'), meta: { title: '会员配置' } },
        { path: 'membership/orders', name: 'membership-orders', component: () => import('./views/MembershipOrders.vue'), meta: { title: '会员订单' } },
        { path: 'membership/records', name: 'membership-records', component: () => import('./views/MembershipRecords.vue'), meta: { title: '会员明细' } },
        { path: 'membership/referral', name: 'referral', component: () => import('./views/Referral.vue'), meta: { title: '邀请返佣' } },
        { path: 'membership/redeem-codes', name: 'redeem-codes', component: () => import('./views/RedeemCodes.vue'), meta: { title: '会员兑换码' } },
        { path: 'membership/promotion', name: 'promotion', component: () => import('./views/Promotion.vue'), meta: { title: '推广送会员' } },
        { path: 'refunds', name: 'refunds', component: () => import('./views/Refunds.vue'), meta: { title: '售后工单' } }
      ]
    }
  ]
})

router.beforeEach((to) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (to.path !== '/login' && !token) {
    return { path: '/login' }
  }
  if (to.path === '/login' && token) {
    return { path: '/dashboard' }
  }
  return true
})

router.afterEach((to) => {
  const title = (to.meta.title as string) || ''
  document.title = title ? `${title} - Beacon 管理后台` : 'Beacon 管理后台'
})

export default router
