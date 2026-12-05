/// <reference types="vite/client" />
import { showErrorToast } from '../utils/toast'

function resolveApiBaseUrl() {
  const fromEnv = String(import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '')
  if (fromEnv) {
    return fromEnv.endsWith('/api') ? fromEnv : `${fromEnv}/api`
  }
  return 'http://localhost:5001/api'
}

const API_BASE_URL = resolveApiBaseUrl()
const API_ORIGIN = API_BASE_URL.replace(/\/api$/, '')

export function resolveMediaUrl(url?: string | null): string {
  if (!url) return ''
  const trimmed = url.trim()
  if (!trimmed) return ''
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed
  }
  if (trimmed.startsWith('/')) {
    return `${API_ORIGIN}${trimmed}`
  }
  return `${API_ORIGIN}/${trimmed}`
}

export function formatBrazilDateTime(dateInput?: string | Date | null): string {
  if (!dateInput) return ''
  let d: Date
  if (dateInput instanceof Date) {
    d = dateInput
  } else {
    const raw = String(dateInput).trim()
    if (!raw) return ''
    const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(raw)
    const normalized = !hasTz && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw) ? `${raw}Z` : raw
    d = new Date(normalized)
  }
  if (Number.isNaN(d.getTime())) return ''
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const map: Record<string, string> = {}
  parts.forEach((p) => {
    if (p.type !== 'literal') map[p.type] = p.value
  })
  return `${map.day}/${map.month}/${map.year} às ${map.hour}:${map.minute}`
}

interface RequestOptions {
  method?: string
  body?: unknown
  token?: string
  silentError?: boolean
}

function parseApiErrorPayload(errorData: unknown, fallback: string): string {
  if (!errorData || typeof errorData !== 'object') return fallback
  const obj = errorData as Record<string, unknown>

  // ASP.NET Core ValidationProblemDetails: { errors: { field: ["msg1", "msg2"] } }
  if (obj.errors && typeof obj.errors === 'object' && !Array.isArray(obj.errors)) {
    const messages: string[] = []
    for (const [field, val] of Object.entries(obj.errors as Record<string, unknown>)) {
      if (Array.isArray(val)) {
        for (const item of val) {
          if (typeof item === 'string' && item.trim()) {
            const cleanField = field.replace(/^\$\./, '')
            messages.push(cleanField && cleanField !== 'request' ? `${cleanField}: ${item}` : item)
          }
        }
      } else if (typeof val === 'string' && val.trim()) {
        messages.push(val)
      }
    }
    if (messages.length > 0) {
      return messages.slice(0, 2).join(' | ')
    }
  }

  if (typeof obj.message === 'string' && obj.message.trim()) {
    if (typeof obj.detail === 'string' && obj.detail.trim() && obj.detail !== obj.message) {
      return `${obj.message.trim()} (${obj.detail.trim()})`
    }
    return obj.message.trim()
  }
  if (typeof obj.detail === 'string' && obj.detail.trim()) return obj.detail.trim()
  if (typeof obj.title === 'string' && obj.title.trim()) return obj.title.trim()

  return fallback
}

let lastUnauthorizedEventAt = 0

async function apiRequest<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token, silentError = false } = options
  const upperMethod = method.toUpperCase()
  const isMutation = upperMethod !== 'GET' && upperMethod !== 'HEAD'

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const config: RequestInit = {
    method: upperMethod,
    headers,
  }

  if (body !== undefined) {
    config.body = JSON.stringify(body)
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, config)
  } catch (networkErr) {
    const msg = 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.'
    console.error('[NextStep API Network Error]', { method: upperMethod, endpoint, error: networkErr })
    if (!silentError && isMutation) {
      showErrorToast(msg, 'Ocorreu um erro')
    }
    throw new Error(msg)
  }

  if (!response.ok) {
    let errorMessage = `Erro HTTP ${response.status}${response.statusText ? ` (${response.statusText})` : ''}`
    let rawPayload: unknown = null
    try {
      rawPayload = await response.json()
      errorMessage = parseApiErrorPayload(rawPayload, errorMessage)
    } catch {
      try {
        const text = await response.text()
        if (text && text.trim().length > 0 && text.trim().length < 240) {
          errorMessage = text.trim()
        }
      } catch {
        // ignore body read error
      }
    }

    console.error('[NextStep API Error]', {
      method: upperMethod,
      endpoint,
      status: response.status,
      message: errorMessage,
      payload: rawPayload,
    })

    const isAuthEndpoint =
      endpoint.startsWith('/auth/login') ||
      endpoint.startsWith('/auth/admin-login') ||
      endpoint.startsWith('/auth/admin-recovery') ||
      endpoint.startsWith('/auth/register')

    if (response.status === 401 && token && !isAuthEndpoint) {
      const now = Date.now()
      if (now - lastUnauthorizedEventAt > 2000) {
        lastUnauthorizedEventAt = now
        window.dispatchEvent(new CustomEvent('nextstep:unauthorized'))
      }
      throw new Error('Sessão expirada ou inválida. Faça login novamente.')
    }

    if (!silentError && isMutation) {
      showErrorToast(errorMessage, 'Ocorreu um erro')
    }

    throw new Error(errorMessage)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return response.json()
}

// Health
export interface HealthStatus {
  status: string
  databaseConnected: boolean
  usersCount: number
  aiConfigured?: boolean
  aiStatus?: string
  aiProvider?: string
  aiModel?: string
  timestamp: string
}

export const healthApi = {
  check: () => apiRequest<HealthStatus>('/health'),
}

// Notifications (PostgreSQL-backed with isRead)
export interface NotificationDto {
  id: string
  title: string
  description: string
  path: string
  variant: 'info' | 'approved' | 'rejected' | 'warning'
  isRead: boolean
  createdAt: string
}

export const notificationsApi = {
  getAll: (token?: string) =>
    apiRequest<NotificationDto[]>('/notifications', { token, silentError: true }),
  markRead: (notificationId: string, token?: string) =>
    apiRequest<{ id: string; isRead: boolean }>('/notifications/read', {
      method: 'POST',
      body: { notificationId },
      token,
      silentError: true,
    }),
  markAllRead: (notificationIds: string[], token?: string) =>
    apiRequest<{ markedCount: number; isRead: boolean }>('/notifications/read-all', {
      method: 'POST',
      body: { notificationIds },
      token,
      silentError: true,
    }),
}

// Auth
export const authApi = {
  login: (email: string, password: string) =>
    apiRequest<{
      token: string
      user: {
        id: string
        fullName: string
        email: string
        role: string | number
        nexPoints?: number
        photoUrl?: string
        mustChangePassword?: boolean
        passwordResetRequested?: boolean
      }
    }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  forgotPassword: (email: string) =>
    apiRequest<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: { email },
    }),
  adminRecovery: (data: { email: string; recoveryKey: string; newPassword: string }) =>
    apiRequest<{ message: string }>('/auth/admin-recovery', {
      method: 'POST',
      body: data,
    }),
}

// Users
export interface User {
  id: string
  fullName: string
  email: string
  role: 'Common' | 'Admin'
  nexPoints: number
  photoUrl?: string
  mustChangePassword?: boolean
  passwordResetRequested?: boolean
  passwordResetRequestedAt?: string
  createdAt: string
}

export interface UpdateUserData {
  fullName: string
  email: string
  password?: string
  photoUrl?: string
  role?: 'Common' | 'Admin'
}

export const usersApi = {
  getAll: (token?: string) => apiRequest<User[]>('/users', { token }),
  getById: (id: string, token?: string) => apiRequest<User>(`/users/${id}`, { token }),
  create: (data: CreateUserData, token?: string) =>
    apiRequest<User>('/users', {
      method: 'POST',
      body: { ...data, role: data.role === 'Admin' ? 1 : 0 },
      token,
    }),
  update: (id: string, data: UpdateUserData, token?: string) =>
    apiRequest<User>(`/users/${id}`, {
      method: 'PUT',
      body: {
        ...data,
        ...(data.role !== undefined ? { role: data.role === 'Admin' ? 1 : 0 } : {}),
      },
      token,
    }),
  delete: (id: string, token?: string) =>
    apiRequest(`/users/${id}`, { method: 'DELETE', token }),
}

export interface CreateUserData {
  fullName: string
  email: string
  password: string
  photoUrl?: string
  role: 'Common' | 'Admin'
}

// Courses
export interface CreateCourseData {
  title: string
  description: string
  thumbnailUrl?: string
  totalLessons: number
  totalXp: number
  level: number
  categoryId: string
}

export const coursesApi = {
  getAll: (token?: string) => apiRequest<Course[]>('/courses', { token }),
  getById: (id: string, token?: string) => apiRequest<Course>(`/courses/${id}`, { token }),
  getUserCourses: (userId: string, token?: string) => apiRequest<UserCourse[]>(`/courses/user/${userId}`, { token }),
  enroll: (courseId: string, token?: string) =>
    apiRequest(`/courses/${courseId}/enroll`, { method: 'POST', token }),
  advanceLesson: (courseId: string, token?: string) =>
    apiRequest<UserCourse>(`/courses/${courseId}/advance`, { method: 'POST', token }),
  create: (data: CreateCourseData, token?: string) =>
    apiRequest<Course>('/courses', { method: 'POST', body: data, token }),
  update: (id: string, data: CreateCourseData, token?: string) =>
    apiRequest<Course>(`/courses/${id}`, { method: 'PUT', body: data, token }),
  delete: (id: string, token?: string) =>
    apiRequest(`/courses/${id}`, { method: 'DELETE', token }),
}

// Quizzes
export interface QuizOptionDto {
  id: string
  optionText: string
  isCorrect: boolean
}

export type QuestionTypeCode = 'mc' | 'tf' | 'open' | 'fill' | 'drag'

export interface QuizQuestionDto {
  id: string
  questionText: string
  questionType?: QuestionTypeCode
  options: QuizOptionDto[]
}

export interface QuizDto {
  id: string
  activityId: string
  title: string
  description: string
  category: string
  modality: string
  sourceTitle: string
  xpAmount: number
  level: number
  levelLabel: string
  authorName: string
  questionsCount: number
  assignedUsersCount: number
  assignedUserIds?: string[]
  respondentsCount?: number
  passedCount?: number
  failedCount?: number
  averageScore?: number
  userCompleted: boolean
  userScore: number
  createdAt: string
  questions: QuizQuestionDto[]
}

export interface QuizMetricsDto {
  quizId: string
  title: string
  createdAt: string
  assignedUsersCount: number
  respondentsCount: number
  attemptsCount: number
  passedCount: number
  failedCount: number
  averageScore: number
  assignedUsers: {
    userId: string
    userName: string
    userEmail: string
    completed: boolean
    score: number
    passed: boolean
    completedAt?: string | null
  }[]
  attempts: {
    id: string
    userId: string
    userName: string
    userEmail: string
    scorePercentage: number
    correctCount: number
    totalQuestions: number
    passed: boolean
    xpStatus: string
    createdAt: string
  }[]
}

export interface TeamInsightResponse {
  insight: string
  usedGemini: boolean
  groupName: string
  targetUserIds: string[]
  totalUsersCount: number
  activeUsersCount: number
  totalAttempts: number
  passedAttempts: number
  failedAttempts: number
  averageScore: number
  wrongQuestionsSummary: string[]
  wrongQaItems: { question: string; correctAnswer: string }[]
}

export interface CreateQuizData {
  title: string
  description?: string
  category?: string
  modality?: string
  sourceTitle?: string
  xpAmount: number
  level: number
  activityType?: number
  questions: {
    questionText: string
    questionType?: QuestionTypeCode
    options: { optionText: string; isCorrect: boolean }[]
  }[]
}

export interface QuizSubmissionResult {
  quizId: string
  quizTitle: string
  scorePercentage: number
  correctCount: number
  totalQuestions: number
  passed: boolean
  xpEarned: number
  xpPendingApproval?: boolean
  questionResults: {
    questionId: string
    questionText: string
    userAnswer: string
    correctAnswer: string
    isCorrect: boolean
  }[]
  newlyAwardedBadges?: UserBadge[]
}

export interface PendingQuizXpApproval {
  id: string
  userId: string
  userName: string
  userEmail: string
  quizTitle: string
  scorePercentage: number
  correctCount: number
  totalQuestions: number
  xpEarned: number
  status?: 'Pending' | 'Approved' | 'Rejected'
  rejectionReason?: string
  createdAt: string
}

export const quizzesApi = {
  getAll: (token?: string) => apiRequest<QuizDto[]>('/quizzes', { token }),
  getById: (id: string, token?: string) => apiRequest<QuizDto>(`/quizzes/${id}`, { token }),
  create: (data: CreateQuizData, token?: string) =>
    apiRequest<QuizDto>('/quizzes', { method: 'POST', body: data, token }),
  generateWithAi: (
    data: {
      topicTitle: string
      category?: string
      modality?: string
      level: number
      xpAmount: number
      saveToDatabase?: boolean
      customTitle?: string
      customDescription?: string
      reinforcementContext?: string
      wrongQuestions?: { question: string; correctAnswer?: string }[]
    },
    token?: string
  ) =>
    apiRequest<QuizDto | { quiz: QuizDto; usedGemini: boolean; sourceMatched?: boolean }>(
      '/quizzes/generate-ai',
      { method: 'POST', body: data, token }
    ),
  submit: (
    quizId: string,
    data: {
      userId?: string
      answers: { questionId: string; selectedOptionId?: string; answerText?: string }[]
    },
    token?: string
  ) => apiRequest<QuizSubmissionResult>(`/quizzes/${quizId}/submit`, { method: 'POST', body: data, token }),
  getPendingXp: (token?: string, includeAll = false) =>
    apiRequest<PendingQuizXpApproval[]>(`/quizzes/pending-xp${includeAll ? '?includeAll=true' : ''}`, { token }),
  approveAttemptXp: (logId: string, token?: string) =>
    apiRequest<{ message: string; xpCredited: number }>(`/quizzes/attempts/${logId}/approve-xp`, {
      method: 'POST',
      token,
    }),
  rejectAttemptXp: (logId: string, reason?: string, token?: string) =>
    apiRequest<{ message: string }>(`/quizzes/attempts/${logId}/reject-xp`, {
      method: 'POST',
      body: { reason: reason || '' },
      token,
    }),
  assignUsers: (quizId: string, userIds: string[], token?: string) =>
    apiRequest<{ assignedCount: number; totalSelected: number }>(`/quizzes/${quizId}/assign`, {
      method: 'POST',
      body: { userIds },
      token,
    }),
  getUserAttempts: (userId: string, token?: string) =>
    apiRequest<
      {
        id: string
        action?: string
        createdAt: string
        details: {
          quizId: string
          quizTitle: string
          scorePercentage: number
          correctCount: number
          totalQuestions: number
          xpEarned: number
          rejectionReason?: string
          qaList?: {
            questionText: string
            userAnswer: string
            correctAnswer: string
            isCorrect: boolean
          }[]
        }
      }[]
    >(`/quizzes/user-attempts/${userId}`, { token }),
  delete: (id: string, token?: string) => apiRequest(`/quizzes/${id}`, { method: 'DELETE', token }),
  generateInsight: (
    data: {
      attemptLogId?: string
      userId?: string
      quizId?: string
      userName?: string
      activityTitle?: string
      score?: string
      qaList?: {
        question: string
        userAnswer: string
        correctAnswer: string
        isCorrect: boolean
      }[]
    },
    token?: string
  ) =>
    apiRequest<{
      insight: string
      usedGemini: boolean
      qaList?: {
        question: string
        userAnswer: string
        correctAnswer: string
        isCorrect: boolean
      }[]
      wrongQaItems?: { question: string; correctAnswer: string }[]
      wrongQuestionsSummary?: string[]
    }>('/quizzes/generate-insight', {
      method: 'POST',
      body: data,
      token,
    }),
  getMetrics: (quizId: string, token?: string) =>
    apiRequest<QuizMetricsDto>(`/quizzes/${quizId}/metrics`, { token }),
  generateTeamInsight: (data: { userIds?: string[]; groupName?: string }, token?: string) =>
    apiRequest<TeamInsightResponse>('/quizzes/generate-team-insight', {
      method: 'POST',
      body: data,
      token,
    }),
  generateUserProfileInsight: (userId: string, token?: string) =>
    apiRequest<{
      insight: string
      usedGemini: boolean
      userName: string
      summary: {
        rankPosition: number
        totalRankedUsers: number
        nexPoints: number
        currentStreak: number
        longestStreak: number
        activeDaysLast30: number
        forumQuestionsCount: number
        forumCommentsCount: number
        forumSolutionsCount: number
        approvedProcessesCount: number
        approvedContentsCount: number
        approvedReviewsCount: number
        badgesCount: number
        recentActivitiesCount: number
        averageRecentScore: number
      }
      wrongQaItems: { question: string; correctAnswer: string }[]
      wrongQuestionsSummary: string[]
    }>(`/quizzes/generate-user-profile-insight/${userId}`, {
      method: 'POST',
      token,
    }),
}

// Processes
export interface ProcessDto {
  id: string
  title: string
  subtitle: string
  description: string
  category: string
  author: string
  authorId?: string
  authorEmail?: string
  authorPoints?: number
  authorPhoto?: string
  status: string
  rawStatus?: string
  rejectionReason?: string
  steps?: string[]
  createdAt?: string
}

export interface ProcessReviewDto {
  id: string
  processId: string
  processTitle: string
  category?: string
  status: 'Pending' | 'Approved' | 'Rejected'
  xpAmount: number
  rejectionReason?: string
  createdAt: string
}

export interface PendingProcessReviewDto {
  id: string
  userId: string
  userName: string
  userEmail: string
  userPhoto?: string
  userPoints: number
  processId: string
  processTitle: string
  category?: string
  xpAmount: number
  status?: 'Pending' | 'Approved' | 'Rejected'
  rejectionReason?: string
  createdAt: string
}

export interface DashboardConfigDto {
  featuredProcessId?: string | null
  mainProcessIds?: string[]
}

export interface CreateProcessData {
  title: string
  subtitle: string
  description: string
  category: string
  author?: string
  steps?: string[]
}

export const processesApi = {
  getAll: (token?: string, includeAll = false) =>
    apiRequest<ProcessDto[]>(`/processes${includeAll ? '?includeAll=true' : ''}`, { token }),
  getPending: (token?: string) => apiRequest<ProcessDto[]>('/processes/pending', { token }),
  getMySubmissions: (token?: string) => apiRequest<ProcessDto[]>('/processes/my-submissions', { token }),
  getDashboardConfig: (token?: string) => apiRequest<DashboardConfigDto>('/processes/dashboard-config', { token }),
  saveDashboardConfig: (data: DashboardConfigDto, token?: string) =>
    apiRequest<DashboardConfigDto>('/processes/dashboard-config', { method: 'PUT', body: data, token }),
  completeReview: (id: string, token?: string) =>
    apiRequest<{ id: string; status: string; xpAmount: number; message: string }>(`/processes/${id}/complete-review`, {
      method: 'POST',
      token,
    }),
  getMyReviews: (token?: string) => apiRequest<ProcessReviewDto[]>('/processes/my-reviews', { token }),
  getPendingReviews: (token?: string, includeAll = false) =>
    apiRequest<PendingProcessReviewDto[]>(`/processes/pending-reviews${includeAll ? '?includeAll=true' : ''}`, { token }),
  approveReview: (logId: string, token?: string) =>
    apiRequest<{ message: string; xpCredited: number }>(`/processes/reviews/${logId}/approve`, {
      method: 'POST',
      token,
    }),
  rejectReview: (logId: string, reason?: string, token?: string) =>
    apiRequest<{ message: string }>(`/processes/reviews/${logId}/reject`, {
      method: 'POST',
      body: { reason: reason || '' },
      token,
    }),
  create: (data: CreateProcessData, token?: string) =>
    apiRequest<ProcessDto>('/processes', { method: 'POST', body: data, token }),
  update: (id: string, data: CreateProcessData, token?: string) =>
    apiRequest<ProcessDto>(`/processes/${id}`, { method: 'PUT', body: data, token }),
  approve: (id: string, token?: string) =>
    apiRequest<ProcessDto>(`/processes/${id}/approve`, { method: 'POST', token }),
  reject: (id: string, reason?: string, token?: string) =>
    apiRequest<ProcessDto>(`/processes/${id}/reject`, {
      method: 'POST',
      body: { reason: reason || '' },
      token,
    }),
  delete: (id: string, token?: string) =>
    apiRequest(`/processes/${id}`, { method: 'DELETE', token }),
}

// Badges
export interface UpsertBadgeData {
  name: string
  description: string
  iconUrl?: string
  rarity: number
  requiredPoints: number
  criteria?: string
}

export const badgesApi = {
  getAll: (token?: string) => apiRequest<Badge[]>('/badges', { token }),
  getUserBadges: (userId: string, token?: string) => apiRequest<UserBadge[]>(`/badges/user/${userId}`, { token }),
  checkBadges: (userId: string, token?: string) =>
    apiRequest<{ awarded: boolean; count: number; badges: UserBadge[]; message: string }>(
      `/badges/check/${userId}`,
      { method: 'POST', token }
    ),
  getUnreadNotifications: (userId: string, token?: string) =>
    apiRequest<{ count: number; badges: UserBadge[] }>(`/badges/notifications/${userId}`, { token }),
  runWorkerNow: (token?: string) =>
    apiRequest<{ awardedCount: number; message: string }>('/badges/run-worker', { method: 'POST', token }),
  generateSql: (data: { name: string; description: string; requiredPoints: number }, token?: string) =>
    apiRequest<{ sql: string; usedGemini: boolean }>('/badges/generate-sql', {
      method: 'POST',
      body: data,
      token,
    }),
  create: (data: UpsertBadgeData, token?: string) =>
    apiRequest<Badge>('/badges', { method: 'POST', body: data, token }),
  update: (id: string, data: UpsertBadgeData, token?: string) =>
    apiRequest<Badge>(`/badges/${id}`, { method: 'PUT', body: data, token }),
  delete: (id: string, token?: string) =>
    apiRequest(`/badges/${id}`, { method: 'DELETE', token }),
}

// Ranks
export const ranksApi = {
  getAll: (token?: string) => apiRequest<Rank[]>('/ranks', { token }),
  getUserRank: (userId: string, token?: string) => apiRequest<UserRank>(`/ranks/user/${userId}`, { token }),
  getLeaderboard: (token?: string) => apiRequest<LeaderboardEntry[]>('/ranks/leaderboard', { token }),
}

// Stats
export const statsApi = {
  getUserStats: (userId: string, token?: string) => apiRequest<UserStats>(`/stats/user/${userId}`, { token }),
  addXp: (userId: string, xp: number, token?: string) =>
    apiRequest<UserStats>(`/stats/user/${userId}/add-xp`, { method: 'POST', body: { xp }, token }),
}

// Categories
export const categoriesApi = {
  getAll: (token?: string) => apiRequest<Category[]>('/categories', { token }),
  getById: (id: string, token?: string) => apiRequest<Category>(`/categories/${id}`, { token }),
  create: (data: CreateCategoryData, token?: string) =>
    apiRequest<Category>('/categories', { method: 'POST', body: data, token }),
  update: (id: string, data: CreateCategoryData, token?: string) =>
    apiRequest(`/categories/${id}`, { method: 'PUT', body: data, token }),
  delete: (id: string, token?: string) =>
    apiRequest(`/categories/${id}`, { method: 'DELETE', token }),
}

export interface CreateCategoryData {
  name: string
  description?: string
}

export interface Category {
  id: string
  name: string
  description?: string
  createdAt: string
}

// Case Studies
export const caseStudiesApi = {
  getAll: (token?: string) => apiRequest<Content[]>('/casestudies', { token }),
  getAdminAll: (token?: string) => apiRequest<Content[]>('/casestudies/admin-all', { token }),
  submit: (data: SubmitCaseStudyData, token?: string) =>
    apiRequest<Content>('/casestudies/submit', { method: 'POST', body: data, token }),
  getPending: (token?: string) => apiRequest<Content[]>('/casestudies/pending', { token }),
  getMySubmissions: (token?: string) => apiRequest<Content[]>('/casestudies/my-submissions', { token }),
  approve: (id: string, token?: string) =>
    apiRequest(`/casestudies/${id}/approve`, { method: 'POST', token }),
  reject: (id: string, reason?: string, token?: string) =>
    apiRequest(`/casestudies/${id}/reject`, {
      method: 'POST',
      body: { reason: reason || '' },
      token,
    }),
  update: (id: string, data: Partial<SubmitCaseStudyData>, token?: string) =>
    apiRequest<Content>(`/casestudies/${id}`, { method: 'PUT', body: data, token }),
  delete: (id: string, token?: string) =>
    apiRequest(`/casestudies/${id}`, { method: 'DELETE', token }),
}

// Forum & Known Errors
export interface ForumCommentDto {
  id: string
  author: string
  time: string
  content: string
  votes: number
  isSolution?: boolean
}

export interface ForumQuestionDto {
  id: string
  title: string
  description: string
  author: string
  time: string
  votes: number
  answers: number
  views: number
  tag: string
  hasBestAnswer?: boolean
  isKnownError?: boolean
  userVoted?: boolean
  comments: ForumCommentDto[]
}

export interface KnownErrorDto {
  id: string
  title: string
  description: string
  type: 'error' | 'warning'
  category: string
  severity: 'Crítico' | 'Moderado' | 'Aviso'
  solution: string
  stepsToFix?: string[]
  source: 'Sistema' | 'Fórum'
  relatedForumId?: string
  authorId?: string
}

// Store (Produtos & Resgates NexP persistidos em PostgreSQL)
export interface StoreProductDto {
  id: string
  title: string
  description: string
  cost: number
  imageUrl: string
  category: string
  stock: number
  createdAt?: string
}

export interface StoreRedemptionDto {
  id: string
  productId: string
  productTitle: string
  productDescription: string
  productImageUrl: string
  cost: number
  userId: string
  userName: string
  userEmail: string
  userPhoto?: string
  userPoints: number
  status: 'Pending' | 'Approved' | 'Rejected'
  rejectionReason?: string
  createdAt: string
  updatedAt?: string
}

export const storeApi = {
  getProducts: (token?: string) => apiRequest<StoreProductDto[]>('/store/products', { token }),
  createProduct: (
    data: { title: string; description: string; cost: number; imageUrl: string; category: string; stock?: number },
    token?: string
  ) => apiRequest<StoreProductDto>('/store/products', { method: 'POST', body: data, token }),
  updateProduct: (
    id: string,
    data: { title: string; description: string; cost: number; imageUrl: string; category: string; stock?: number },
    token?: string
  ) => apiRequest<StoreProductDto>(`/store/products/${id}`, { method: 'PUT', body: data, token }),
  deleteProduct: (id: string, token?: string) =>
    apiRequest<void>(`/store/products/${id}`, { method: 'DELETE', token }),
  getRedemptions: (token?: string) => apiRequest<StoreRedemptionDto[]>('/store/redemptions', { token }),
  createRedemption: (
    data: { productId?: string; productTitle: string; productDescription?: string; productImageUrl?: string; cost: number },
    token?: string
  ) => apiRequest<StoreRedemptionDto>('/store/redemptions', { method: 'POST', body: data, token }),
  approveRedemption: (id: string, token?: string) =>
    apiRequest<StoreRedemptionDto>(`/store/redemptions/${id}/approve`, { method: 'POST', token }),
  rejectRedemption: (id: string, reason: string, token?: string) =>
    apiRequest<StoreRedemptionDto>(`/store/redemptions/${id}/reject`, {
      method: 'POST',
      body: { reason },
      token,
    }),
}

export const forumApi = {
  getQuestions: (token?: string) => apiRequest<ForumQuestionDto[]>('/forum/questions', { token }),
  createQuestion: (
    data: { title: string; description: string; tag: string; author?: string; isKnownError: boolean },
    token?: string
  ) => apiRequest<ForumQuestionDto>('/forum/questions', { method: 'POST', body: data, token }),
  toggleVote: (questionId: string | number, token?: string) =>
    apiRequest<{ question: ForumQuestionDto; userVoted: boolean }>(`/forum/questions/${questionId}/vote`, {
      method: 'POST',
      token,
    }),
  incrementView: (questionId: string | number, token?: string) =>
    apiRequest<ForumQuestionDto>(`/forum/questions/${questionId}/view`, { method: 'POST', token }),
  addComment: (
    questionId: string | number,
    data: { content: string; author?: string; isSolution: boolean },
    token?: string
  ) => apiRequest<ForumQuestionDto>(`/forum/questions/${questionId}/comments`, { method: 'POST', body: data, token }),
  toggleCommentSolution: (questionId: string | number, commentId: string | number, token?: string) =>
    apiRequest<ForumQuestionDto>(`/forum/questions/${questionId}/comments/${commentId}/toggle-solution`, {
      method: 'POST',
      token,
    }),
  voteComment: (questionId: string | number, commentId: string | number, token?: string) =>
    apiRequest<ForumQuestionDto>(`/forum/questions/${questionId}/comments/${commentId}/vote`, {
      method: 'POST',
      token,
    }),
  deleteComment: (questionId: string | number, commentId: string | number, token?: string) =>
    apiRequest<ForumQuestionDto>(`/forum/questions/${questionId}/comments/${commentId}`, {
      method: 'DELETE',
      token,
    }),
  deleteQuestion: (questionId: string | number, token?: string) =>
    apiRequest(`/forum/questions/${questionId}`, {
      method: 'DELETE',
      token,
    }),
  toggleKnownError: (questionId: string | number, token?: string) =>
    apiRequest<ForumQuestionDto>(`/forum/questions/${questionId}/toggle-known-error`, { method: 'POST', token }),
  getKnownErrors: (token?: string) => apiRequest<KnownErrorDto[]>('/forum/known-errors', { token }),
  createKnownError: (
    data: {
      title: string
      description: string
      type: 'error' | 'warning'
      category: string
      solution: string
      stepsToFix?: string[]
      source?: string
    },
    token?: string
  ) => apiRequest<KnownErrorDto>('/forum/known-errors', { method: 'POST', body: data, token }),
  updateKnownError: (
    id: string | number,
    data: {
      title: string
      description: string
      type: 'error' | 'warning'
      category: string
      solution: string
      stepsToFix?: string[]
    },
    token?: string
  ) => apiRequest<KnownErrorDto>(`/forum/known-errors/${id}`, { method: 'PUT', body: data, token }),
  deleteKnownError: (id: string | number, token?: string) =>
    apiRequest(`/forum/known-errors/${id}`, { method: 'DELETE', token }),
}

export interface SubmitCaseStudyData {
  title: string
  subtitle: string
  content: string
  categoryId: string
  type?: number
  imageUrl?: string
}

export interface Content {
  id: string
  title: string
  subtitle: string
  description: string
  type: number
  categoryId: string
  categoryName: string
  authorId: string
  authorName: string
  imageUrl?: string
  status: number
  rejectionReason?: string
  createdAt: string
  updatedAt: string
}

// Types
export interface Course {
  id: string
  title: string
  description: string
  thumbnailUrl?: string
  totalLessons: number
  totalXp: number
  level: number
  categoryId: string
  categoryName: string
  authorId: string
  authorName: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface UserCourse {
  id: string
  userId: string
  courseId: string
  courseTitle: string
  courseThumbnail?: string
  completedLessons: number
  totalLessons: number
  progressPercentage: number
  isCompleted: boolean
  xpEarned: number
  completedAt?: string
  startedAt: string
  updatedAt: string
}

export interface Badge {
  id: string
  name: string
  description: string
  iconUrl: string
  rarity: number
  requiredPoints: number
  criteria?: string
  isActive: boolean
  createdAt: string
}

export interface UserBadge {
  id: string
  userId: string
  badgeId: string
  badgeName: string
  badgeDescription: string
  badgeIconUrl: string
  badgeRarity: string
  earnedAt: string
  isDisplayed: boolean
}

export interface Rank {
  id: string
  name: string
  description: string
  minPoints: number
  maxPoints: number
  iconUrl: string
  color: string
  position: number
}

export interface UserRank {
  id: string
  userId: string
  rankId: string
  rankName: string
  rankDescription: string
  rankIconUrl: string
  rankColor: string
  currentPoints: string
  achievedAt: string
}

export interface LeaderboardEntry {
  userId: string
  userName: string
  userPhotoUrl?: string
  totalXp: number
  currentLevel: number
  position: number
  rankName: string
  rankIconUrl: string
}

export interface UserStats {
  id: string
  userId: string
  totalXp: number
  currentLevel: number
  xpToNextLevel: number
  coursesCompleted: number
  activitiesCompleted: number
  badgesEarned: number
  currentStreak: number
  longestStreak: number
  lastActivityDate?: string
}

export const uploadsApi = {
  uploadImage: async (file: File, token?: string): Promise<{ url: string; defaultUrl?: string }> => {
    const formData = new FormData()
    formData.append('file', file)

    const headers: Record<string, string> = {}
    if (token) {
      headers['Authorization'] = `Bearer ${token}`
    }

    const response = await fetch(`${API_BASE_URL}/uploads/image`, {
      method: 'POST',
      headers,
      body: formData,
    })

    if (!response.ok) {
      let errorMessage = `Erro no upload: ${response.status} ${response.statusText}`
      try {
        const errorData = await response.json()
        if (errorData?.message) errorMessage = errorData.message
      } catch {
        // ignore
      }
      throw new Error(errorMessage)
    }

    return response.json()
  },
}
