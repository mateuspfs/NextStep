import { useState, useEffect } from 'react'
import {
  Users,
  Brain,
  ClipboardList,
  Pencil,
  Trash2,
  Sparkles,
  Zap,
  X,
  CheckCircle2,
  XCircle,
  Save,
  KeyRound,
  Copy,
  Eye,
  Calendar,
} from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { usersApi, caseStudiesApi, processesApi, quizzesApi, resolveMediaUrl, formatBrazilDateTime, Content, ProcessDto } from '../../services/api'
import { useApi } from '../../hooks/useApi'
import {
  getSavedActivityInsights,
  saveActivityInsight,
  deleteActivityInsight,
  SavedActivityInsight,
} from '../../utils/nexpStore'
import { showToast, showConfirm } from '../../utils/toast'
import Card from '../../components/ui/Card'
import Button from '../../components/ui/Button'
import Badge from '../../components/ui/Badge'
import ImageUploadField from '../../components/ui/ImageUploadField'

interface User {
  id: string
  fullName: string
  email: string
  role: 'Common' | 'Admin'
  nexPoints: number
  photoUrl?: string
  passwordResetRequested?: boolean
  createdAt: string
}

interface AnsweredActivityRecord {
  id: string
  title: string
  category: string
  score: string
  xpEarned: number
  completedAt: string
  savedInsight?: string
  qaList: {
    question: string
    userAnswer: string
    correctAnswer: string
    isCorrect: boolean
  }[]
}

const getAnsweredActivitiesForUser = (user: User): AnsweredActivityRecord[] => [
  {
    id: `act-${user.id}-1`,
    title: 'Protocolo de Resposta a Incidentes e LGPD',
    category: 'Segurança',
    score: '80% (4/5 acertos)',
    xpEarned: 80,
    completedAt: '12/11/2026',
    qaList: [
      {
        question: 'Qual é a primeira ação obrigatória ao detectar vazamento de credencial?',
        userAnswer: 'Notificar o cliente externo antes de isolar o servidor.',
        correctAnswer: 'Isolar imediatamente o serviço ou revogar a credencial afetada.',
        isCorrect: false,
      },
      {
        question: 'Onde deve ser documentado o relatório pós-incidente?',
        userAnswer: 'Na Central de Erros Conhecidos e Base Colaborativa.',
        correctAnswer: 'Na Central de Erros Conhecidos e Base Colaborativa.',
        isCorrect: true,
      },
      {
        question: 'Qual o prazo interno para abertura da sala de crise em severidade crítica?',
        userAnswer: 'Imediatamente (até 15 minutos após detecção).',
        correctAnswer: 'Imediatamente (até 15 minutos após detecção).',
        isCorrect: true,
      },
    ],
  },
  {
    id: `act-${user.id}-2`,
    title: 'Fluxo de Revisão Editorial e Validação de SEO',
    category: 'Editorial & Técnico',
    score: '67% (2/3 acertos)',
    xpEarned: 60,
    completedAt: '10/11/2026',
    qaList: [
      {
        question: 'Qual atributo é indispensável em imagens para acessibilidade e indexação?',
        userAnswer: 'Atributo alt descritivo.',
        correctAnswer: 'Atributo alt descritivo.',
        isCorrect: true,
      },
      {
        question: 'Como evitar penalidade de conteúdo duplicado em artigos republicados?',
        userAnswer: 'Remover todas as meta tags da página.',
        correctAnswer: 'Configurar a tag rel="canonical" apontando para a URL original.',
        isCorrect: false,
      },
    ],
  },
]

export default function UsersManagement() {
  const { token } = useAuth()
  const { data: users, loading, refetch } = useApi<User[]>(
    () => usersApi.getAll(token || undefined),
    [token]
  )

  const [allContents, setAllContents] = useState<Content[]>([])
  const [allProcesses, setAllProcesses] = useState<ProcessDto[]>([])
  const [activeTab, setActiveTab] = useState<'users' | 'insights'>('users')

  // User details modal + activities state
  const [selectedUserDetails, setSelectedUserDetails] = useState<User | null>(null)
  const [userRealAttemptsMap, setUserRealAttemptsMap] = useState<Record<string, AnsweredActivityRecord[]>>({})
  const [selectedActivityModal, setSelectedActivityModal] = useState<{
    user: User
    activity: AnsweredActivityRecord
  } | null>(null)
  const [aiInsightDraft, setAiInsightDraft] = useState('')
  const [isGeneratingAi, setIsGeneratingAi] = useState(false)
  const [activitySavedInsightsMap, setActivitySavedInsightsMap] = useState<Record<string, string>>({})
  const [savedInsightsList, setSavedInsightsList] = useState<SavedActivityInsight[]>(() =>
    getSavedActivityInsights()
  )
  const [reinforcementFeedback, setReinforcementFeedback] = useState<string | null>(null)

  // Team / Group AI Insight + Insights Pagination
  const [showTeamInsightModal, setShowTeamInsightModal] = useState(false)
  const [teamInsightScope, setTeamInsightScope] = useState<'all' | 'group'>('all')
  const [teamGroupName, setTeamGroupName] = useState('')
  const [teamSelectedUserIds, setTeamSelectedUserIds] = useState<string[]>([])
  const [isGeneratingTeamInsight, setIsGeneratingTeamInsight] = useState(false)
  const [insightSearch, setInsightSearch] = useState('')
  const [insightPage, setInsightPage] = useState(1)
  const [expandedInsightIds, setExpandedInsightIds] = useState<Record<string, boolean>>({})
  const [isGeneratingProfileInsight, setIsGeneratingProfileInsight] = useState(false)
  const [userProfileInsightMap, setUserProfileInsightMap] = useState<
    Record<
      string,
      {
        insight: string
        usedGemini: boolean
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
      }
    >
  >({})
  const INSIGHTS_PER_PAGE = 4

  // User Create / Edit Modal
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [showPassword, setShowPassword] = useState(true)
  const [copiedPassword, setCopiedPassword] = useState(false)
  const [newUser, setNewUser] = useState({
    fullName: '',
    email: '',
    password: '',
    photoUrl: '',
    role: 'Common' as 'Common' | 'Admin',
  })

  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<'All' | 'Admin' | 'Common'>('All')

  useEffect(() => {
    Promise.allSettled([
      caseStudiesApi.getAdminAll(token || undefined),
      processesApi.getAll(token || undefined),
    ]).then(([contRes, procRes]) => {
      if (contRes.status === 'fulfilled' && contRes.value) setAllContents(contRes.value)
      if (procRes.status === 'fulfilled' && procRes.value) setAllProcesses(procRes.value)
    })
  }, [token])

  const generateTempPassword = () => {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
    const lower = 'abcdefghijkmnopqrstuvwxyz'
    const digits = '23456789'
    const symbols = '!@#$*'
    const pick = (str: string) => str[Math.floor(Math.random() * str.length)]
    const raw = [
      'Nx',
      pick(upper),
      pick(lower),
      pick(lower),
      pick(digits),
      pick(digits),
      pick(digits),
      pick(symbols),
      pick(upper),
    ].join('')
    setNewUser((prev) => ({ ...prev, password: raw }))
    setShowPassword(true)
    setCopiedPassword(false)
  }

  const handleCopyPassword = async () => {
    if (!newUser.password) return
    try {
      await navigator.clipboard.writeText(newUser.password)
      setCopiedPassword(true)
      setTimeout(() => setCopiedPassword(false), 2500)
    } catch {
      // ignore
    }
  }

  const normalizeRole = (role: unknown): 'Common' | 'Admin' => {
    const val = String(role)
    return val === '1' || val === 'Admin' || val === 'admin' ? 'Admin' : 'Common'
  }

  const filteredUsers = users?.filter((u) => {
    const matchesSearch =
      u.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase())
    const userRole = normalizeRole(u.role)
    const matchesRole = roleFilter === 'All' || userRole === roleFilter
    return matchesSearch && matchesRole
  })

  const getUserCounters = (u: User) => {
    const userContents = allContents.filter(
      (c) => c.authorId === u.id || c.authorName?.toLowerCase() === u.fullName.toLowerCase()
    )
    const articles = userContents.filter((c) => c.type === 1).length
    const caseStudies = userContents.filter((c) => c.type === 0 || c.type === undefined).length
    const processes = allProcesses.filter(
      (p) => p.authorId === u.id || p.author?.toLowerCase() === u.fullName.toLowerCase()
    ).length
    const activities = getAnsweredActivitiesForUser(u).length
    return { articles, caseStudies, processes, activities }
  }

  const handleOpenEdit = (u: User) => {
    setEditingUser(u)
    setNewUser({
      fullName: u.fullName,
      email: u.email,
      password: '',
      photoUrl: u.photoUrl || '',
      role: normalizeRole(u.role),
    })
    setError('')
    setShowCreateModal(true)
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (
      newUser.password &&
      (newUser.password.length < 8 ||
        !/[A-Z]/.test(newUser.password) ||
        !/[0-9]/.test(newUser.password) ||
        !/[^A-Za-z0-9]/.test(newUser.password))
    ) {
      setError(
        'A senha deve ter no mínimo 8 caracteres, uma letra maiúscula, um número e um caractere especial.'
      )
      return
    }

    setIsCreating(true)
    try {
      if (editingUser) {
        await usersApi.update(
          editingUser.id,
          {
            fullName: newUser.fullName.trim(),
            email: newUser.email.trim(),
            password: newUser.password.trim() || undefined,
            photoUrl: newUser.photoUrl.trim(),
            role: newUser.role,
          },
          token || undefined
        )
      } else {
        await usersApi.create(
          {
            fullName: newUser.fullName.trim(),
            email: newUser.email.trim(),
            password: newUser.password.trim(),
            photoUrl: newUser.photoUrl.trim() || undefined,
            role: newUser.role,
          },
          token || undefined
        )
      }
      setShowCreateModal(false)
      showToast(editingUser ? 'Usuário atualizado!' : 'Novo usuário cadastrado!', {
        type: 'success',
        subtitle: newUser.fullName.trim(),
      })
      setEditingUser(null)
      setNewUser({ fullName: '', email: '', password: '', photoUrl: '', role: 'Common' })
      refetch()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar usuário')
    } finally {
      setIsCreating(false)
    }
  }

  const handleDelete = async (id: string) => {
    const targetUser = users?.find((u) => u.id === id)
    const ok = await showConfirm({
      title: 'Excluir Usuário?',
      message: `Tem certeza que deseja excluir o usuário "${targetUser?.fullName || 'selecionado'}"? Todos os acessos dele serão revogados.`,
      confirmText: 'Sim, Excluir',
      cancelText: 'Cancelar',
      variant: 'danger',
    })
    if (!ok) return
    try {
      await usersApi.delete(id, token || undefined)
      showToast('Usuário excluído com sucesso', { type: 'info' })
      refetch()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir usuário')
    }
  }

  const handleGenerateAiInsight = async () => {
    if (!selectedActivityModal) return
    setIsGeneratingAi(true)
    const { user, activity } = selectedActivityModal
    try {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(activity.id)
      const res = await quizzesApi.generateInsight(
        {
          attemptLogId: isUuid ? activity.id : undefined,
          userId: user.id,
          userName: user.fullName,
          activityTitle: activity.title,
          score: activity.score,
        },
        token || undefined
      )
      setAiInsightDraft(res.insight)
      if (res.qaList && res.qaList.length > 0) {
        setSelectedActivityModal((prev) =>
          prev
            ? {
                ...prev,
                activity: {
                  ...prev.activity,
                  qaList: res.qaList!,
                },
              }
            : prev
        )
      }
      showToast(
        res.usedGemini ? 'Insight gerado com Gemini IA!' : 'Insight gerado (modo fallback)!',
        {
          type: 'success',
          subtitle: res.usedGemini
            ? 'Análise pedagógica personalizada pronta para salvar.'
            : 'Configure GEMINI_API_KEY na API para análises via Gemini.',
        }
      )
    } catch {
      const wrongOnes = activity.qaList.filter((q) => !q.isCorrect)
      const fallback =
        wrongOnes.length > 0
          ? `Diagnóstico para ${user.fullName} na atividade "${activity.title}": O colaborador demonstrou domínio dos fluxos de documentação, porém apresentou lacuna conceitual em "${wrongOnes[0].question}". Recomenda-se incluir esta questão em uma atividade de fixação dirigida.`
          : `Diagnóstico para ${user.fullName}: Aproveitamento integral (100%) na atividade "${activity.title}". Colaborador apto para atuar como multiplicador técnico deste tema.`
      setAiInsightDraft(fallback)
    } finally {
      setIsGeneratingAi(false)
    }
  }

  const handleSaveAiInsight = () => {
    if (!selectedActivityModal || !aiInsightDraft.trim()) return
    const { user, activity } = selectedActivityModal
    setActivitySavedInsightsMap((prev) => ({
      ...prev,
      [activity.id]: aiInsightDraft.trim(),
    }))
    const wrongQa = activity.qaList.filter((q) => !q.isCorrect)
    const wrongQuestions = wrongQa.map((q) => q.question)
    const updatedList = saveActivityInsight({
      id: `ins-${Date.now()}`,
      activityTitle: activity.title,
      userId: user.id,
      userName: user.fullName,
      category: activity.category,
      insightText: aiInsightDraft.trim(),
      wrongQuestionsSummary:
        wrongQuestions.length > 0
          ? wrongQuestions
          : ['Revisão avançada de procedimentos críticos da atividade'],
      wrongQaItems: wrongQa.map((q) => ({
        question: q.question,
        correctAnswer: q.correctAnswer || 'Aplicar o procedimento padrão homologado pela equipe.',
      })),
      createdAt: new Date().toISOString(),
    })
    setSavedInsightsList(updatedList)
    showToast('Insight salvo na aba de Recursos de Aprendizagem!', { type: 'success' })
  }

  const handleCreateReinforcementActivity = async (insight: SavedActivityInsight) => {
    try {
      const allQuizzes = await quizzesApi.getAll(token || undefined).catch(() => [])
      const originalQuiz = allQuizzes.find(
        (q) => q.title.trim().toLowerCase() === insight.activityTitle.trim().toLowerCase()
      )

      const modality = originalQuiz?.modality || insight.modality || 'Múltipla Escolha (Quiz)'
      const category = originalQuiz?.category || insight.category || 'Processos'
      const level = originalQuiz?.level ?? insight.level ?? 1

      const baseItems =
        insight.wrongQaItems && insight.wrongQaItems.length > 0
          ? insight.wrongQaItems
          : insight.wrongQuestionsSummary.map((q) => ({
              question: q,
              correctAnswer: 'Seguir rigorosamente o procedimento oficial documentado na NextStep.',
            }))

      const aiResponse = await quizzesApi.generateWithAi(
        {
          topicTitle: insight.activityTitle,
          category,
          modality,
          level,
          xpAmount: originalQuiz?.xpAmount || 100,
          saveToDatabase: true,
          customTitle: `Reforço Dirigido: ${insight.activityTitle}`,
          customDescription: `Atividade de reforço (${modality}) gerada com IA a partir das questões erradas por ${insight.userName || 'colaborador'} na atividade "${insight.activityTitle}".`,
          reinforcementContext: insight.insightText,
          wrongQuestions: baseItems.map((item) => ({
            question: item.question,
            correctAnswer: item.correctAnswer,
          })),
        },
        token || undefined
      )

      const createdQuiz = 'quiz' in aiResponse ? aiResponse.quiz : aiResponse
      const usedGemini = 'usedGemini' in aiResponse ? aiResponse.usedGemini : false

      const targetUserIdsToAssign =
        insight.targetUserIds && insight.targetUserIds.length > 0
          ? insight.targetUserIds
          : (() => {
              const singleId =
                insight.userId ||
                users?.find((u) => u.fullName.toLowerCase() === (insight.userName || '').toLowerCase())?.id
              return singleId ? [singleId] : []
            })()

      if (createdQuiz?.id && targetUserIdsToAssign.length > 0) {
        await quizzesApi.assignUsers(createdQuiz.id, targetUserIdsToAssign, token || undefined)
      }

      const assignedMsg =
        targetUserIdsToAssign.length > 1
          ? ` e direcionada automaticamente para ${targetUserIdsToAssign.length} colaboradores`
          : targetUserIdsToAssign.length === 1
          ? ` e direcionada automaticamente para ${insight.userName || 'o colaborador'}`
          : ''

      showToast(
        usedGemini ? 'Atividade de reforço gerada com Gemini IA!' : 'Atividade de reforço criada!',
        {
          type: 'success',
          subtitle: `Modalidade: ${modality}${assignedMsg}.`,
        }
      )
      setReinforcementFeedback(
        `Atividade "${createdQuiz.title}" (${modality}) gerada ${usedGemini ? 'com Gemini IA ' : ''}a partir das questões erradas${assignedMsg}!`
      )
      setTimeout(() => setReinforcementFeedback(null), 6000)
    } catch (err) {
      showToast('Erro ao criar atividade de reforço', {
        type: 'error',
        subtitle: err instanceof Error ? err.message : 'Tente novamente.',
      })
    }
  }

  const handleGenerateUserProfileInsight = async (u: User) => {
    if (isGeneratingProfileInsight) return
    setIsGeneratingProfileInsight(true)
    try {
      const res = await quizzesApi.generateUserProfileInsight(u.id, token || undefined)
      setUserProfileInsightMap((prev) => ({
        ...prev,
        [u.id]: {
          insight: res.insight,
          usedGemini: res.usedGemini,
          summary: res.summary,
        },
      }))

      const updatedList = saveActivityInsight({
        id: `ins-360-${Date.now()}`,
        activityTitle: `Análise 360° Completa — ${u.fullName}`,
        userId: u.id,
        userName: u.fullName,
        category: 'Desempenho Geral (360°)',
        insightText: res.insight,
        wrongQuestionsSummary:
          res.wrongQuestionsSummary && res.wrongQuestionsSummary.length > 0
            ? res.wrongQuestionsSummary
            : [],
        wrongQaItems: res.wrongQaItems || [],
        createdAt: new Date().toISOString(),
      })
      setSavedInsightsList(updatedList)
      showToast(
        res.usedGemini ? 'Análise 360° gerada com Gemini IA!' : 'Análise 360° gerada!',
        {
          type: 'success',
          subtitle: `Diagnóstico completo de ${u.fullName} salvo na aba Insights.`,
        }
      )
    } catch {
      showToast('Erro ao gerar análise 360° do colaborador.', { type: 'error' })
    } finally {
      setIsGeneratingProfileInsight(false)
    }
  }

  const handleOpenUserDetails = async (u: User) => {
    setSelectedUserDetails(u)
    if (!userRealAttemptsMap[u.id]) {
      try {
        const logs = await quizzesApi.getUserAttempts(u.id, token || undefined)
        if (logs && logs.length > 0) {
          const mapped: AnsweredActivityRecord[] = logs.map((l) => ({
            id: l.id,
            title: l.details?.quizTitle || 'Quiz Respondido',
            category: 'Atividade Interativa',
            score: `${l.details?.scorePercentage ?? 100}% (${l.details?.correctCount ?? 1}/${l.details?.totalQuestions ?? 1} acertos)`,
            xpEarned: l.details?.xpEarned ?? 50,
            completedAt: formatBrazilDateTime(l.createdAt),
            qaList: (l.details?.qaList || []).map((qa) => ({
              question: qa.questionText,
              userAnswer: qa.userAnswer,
              correctAnswer: qa.correctAnswer,
              isCorrect: qa.isCorrect,
            })),
          }))
          setUserRealAttemptsMap((prev) => ({ ...prev, [u.id]: mapped }))
        }
      } catch {
        // ignore
      }
    }
  }

  const handleGenerateTeamInsight = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isGeneratingTeamInsight) return
    if (teamInsightScope === 'group' && teamSelectedUserIds.length === 0) {
      showToast('Selecione pelo menos 1 colaborador para o grupo.', { type: 'warning' })
      return
    }
    setIsGeneratingTeamInsight(true)
    try {
      const res = await quizzesApi.generateTeamInsight(
        {
          userIds: teamInsightScope === 'group' ? teamSelectedUserIds : undefined,
          groupName: teamGroupName.trim() || undefined,
        },
        token || undefined
      )
      const updated = saveActivityInsight({
        id: `ins-team-${Date.now()}`,
        activityTitle: `Diagnóstico de Desempenho — ${res.groupName}`,
        userName: res.groupName,
        targetUserIds: res.targetUserIds,
        insightText: res.insight,
        wrongQuestionsSummary:
          res.wrongQuestionsSummary && res.wrongQuestionsSummary.length > 0
            ? res.wrongQuestionsSummary
            : ['Nenhuma questão com erro recorrente registrada neste grupo até o momento.'],
        wrongQaItems: res.wrongQaItems || [],
        createdAt: new Date().toISOString(),
      })
      setSavedInsightsList(updated)
      setInsightPage(1)
      setShowTeamInsightModal(false)
      setTeamGroupName('')
      setTeamSelectedUserIds([])
      showToast(
        res.usedGemini ? 'Insight da equipe gerado com Gemini IA!' : 'Insight consolidado gerado!',
        {
          type: 'success',
          subtitle: `${res.totalAttempts} tentativa(s) analisadas • Média: ${res.averageScore}%`,
        }
      )
    } catch {
      showToast('Não foi possível gerar o insight da equipe.', { type: 'error' })
    } finally {
      setIsGeneratingTeamInsight(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-slate-500">Carregando Painel de Usuários...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500 uppercase tracking-wide mb-1">Administração</p>
          <h1 className="text-3xl font-bold text-slate-900">
            Painel de Usuários & Recursos de Aprendizagem
          </h1>
          <p className="text-slate-600 mt-1">
            Acompanhe indicadores individuais, audite respostas de atividades e gere insights com IA para fixação do aprendizado.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingUser(null)
            setNewUser({ fullName: '', email: '', password: '', photoUrl: '', role: 'Common' })
            setShowCreateModal(true)
          }}
        >
          + Novo Usuário (Senha Temporária)
        </Button>
      </div>

      {/* Banner de Solicitações de Reset de Senha */}
      {(() => {
        const resetRequesters = (users || []).filter((u) => u.passwordResetRequested)
        if (resetRequesters.length === 0) return null
        return (
          <Card className="p-4 bg-amber-50 border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-200/70 text-amber-900 flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-amber-950">
                  {resetRequesters.length} colaborador(es) solicitaram redefinição de senha
                </h3>
                <p className="text-xs text-amber-800 mt-0.5">
                  {resetRequesters.map((u) => `${u.fullName} (${u.email})`).join(', ')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              {resetRequesters.slice(0, 2).map((u) => (
                <Button
                  key={u.id}
                  size="sm"
                  onClick={() => {
                    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
                    let rnd = 'Ns!'
                    for (let i = 0; i < 7; i++) {
                      rnd += chars[Math.floor(Math.random() * chars.length)]
                    }
                    rnd += '9'
                    setEditingUser(u)
                    setNewUser({
                      fullName: u.fullName,
                      email: u.email,
                      password: rnd,
                      photoUrl: u.photoUrl || '',
                      role: normalizeRole(u.role),
                    })
                    setError('')
                    setShowCreateModal(true)
                  }}
                >
                  Redefinir: {u.fullName.split(' ')[0]}
                </Button>
              ))}
            </div>
          </Card>
        )
      })()}

      {/* Tabs: Lista Expansiva de Usuários vs Aba de Insights / Recursos de Aprendizagem */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors inline-flex items-center gap-2 ${
            activeTab === 'users'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Users className="w-4 h-4" /> Lista Expansiva de Usuários ({users?.length ?? 0})
        </button>
        <button
          onClick={() => setActiveTab('insights')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors inline-flex items-center gap-2 ${
            activeTab === 'insights'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Brain className="w-4 h-4" /> Recursos de Aprendizagem & Insights IA ({savedInsightsList.length})
        </button>
      </div>

      {reinforcementFeedback && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm font-semibold flex items-center justify-between">
          <span>{reinforcementFeedback}</span>
          <button onClick={() => setReinforcementFeedback(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'users' ? (
        <>
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <input
                type="text"
                placeholder="Buscar colaborador por nome ou e-mail..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex items-center gap-2">
              {(['All', 'Admin', 'Common'] as const).map((role) => (
                <button
                  key={role}
                  onClick={() => setRoleFilter(role)}
                  className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                    roleFilter === role
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {role === 'All' ? 'Todos' : role === 'Admin' ? 'Admins' : 'Comuns'}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">{error}</div>
          )}

          {/* Clean Users List (Detalhes no Modal) */}
          <div className="space-y-3">
            {filteredUsers?.map((u) => (
              <Card key={u.id} className="p-4 hover:border-blue-200 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {resolveMediaUrl(u.photoUrl) ? (
                      <img
                        src={resolveMediaUrl(u.photoUrl)}
                        alt={u.fullName}
                        className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center text-white text-base font-bold shrink-0">
                        {u.fullName.charAt(0)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">{u.fullName}</h3>
                        <Badge variant={normalizeRole(u.role) === 'Admin' ? 'info' : 'default'}>
                          {normalizeRole(u.role) === 'Admin' ? 'Admin' : 'Comum'}
                        </Badge>
                        {u.passwordResetRequested && (
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(u)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200 transition-colors"
                            title="Clique para gerar uma nova senha temporária para este usuário"
                          >
                            <KeyRound className="w-3 h-3" /> Solicitou reset de senha
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        {u.email}
                        {u.createdAt ? ` • Criado em ${formatBrazilDateTime(u.createdAt)}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" variant="outline" onClick={() => handleOpenUserDetails(u)}>
                      <Eye className="w-4 h-4 mr-1.5" /> Detalhes
                    </Button>
                    <button
                      onClick={() => handleOpenEdit(u)}
                      title="Editar Usuário"
                      className="p-2 text-slate-500 hover:text-blue-600 rounded-lg hover:bg-slate-100"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(u.id)}
                      title="Excluir Usuário"
                      className="p-2 text-slate-500 hover:text-red-600 rounded-lg hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      ) : (
        /* Aba de Recursos de Aprendizagem & Insights de IA (com Paginação e Gerador de Equipe/Grupo) */
        (() => {
          const filteredInsights = savedInsightsList.filter((ins) => {
            if (!insightSearch.trim()) return true
            const q = insightSearch.toLowerCase()
            return (
              ins.activityTitle.toLowerCase().includes(q) ||
              (ins.userName || '').toLowerCase().includes(q) ||
              ins.insightText.toLowerCase().includes(q)
            )
          })
          const totalInsightPages = Math.max(1, Math.ceil(filteredInsights.length / INSIGHTS_PER_PAGE))
          const safePage = Math.min(insightPage, totalInsightPages)
          const paginatedInsights = filteredInsights.slice(
            (safePage - 1) * INSIGHTS_PER_PAGE,
            safePage * INSIGHTS_PER_PAGE
          )

          return (
            <div className="space-y-5">
              <Card className="p-6 bg-gradient-to-r from-purple-950 via-indigo-900 to-slate-900 text-white border-0">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold mb-1 flex items-center gap-2">
                      <Brain className="w-6 h-6 text-purple-300" /> Insights de IA & Diagnóstico da Equipe
                    </h2>
                    <p className="text-xs text-purple-100 leading-relaxed max-w-2xl">
                      Gere diagnósticos pedagógicos com Gemini IA para toda a equipe ou para um grupo selecionado de colaboradores, acompanhe lacunas técnicas e crie atividades de reforço direcionadas.
                    </p>
                  </div>
                  <Button
                    onClick={() => {
                      setTeamInsightScope('all')
                      setTeamGroupName('')
                      setTeamSelectedUserIds([])
                      setShowTeamInsightModal(true)
                    }}
                    className="bg-purple-600 hover:bg-purple-500 text-white shrink-0"
                  >
                    <Sparkles className="w-4 h-4 mr-1.5" /> Gerar Insight de Equipe / Grupo
                  </Button>
                </div>
              </Card>

              {/* Busca e resumo de paginação */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <input
                  type="text"
                  value={insightSearch}
                  onChange={(e) => {
                    setInsightSearch(e.target.value)
                    setInsightPage(1)
                  }}
                  placeholder="Filtrar insights por atividade, colaborador, grupo ou palavra-chave..."
                  className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-purple-500"
                />
                <span className="text-xs text-slate-500 shrink-0">
                  {filteredInsights.length} insight(s) • Página {safePage} de {totalInsightPages}
                </span>
              </div>

              {paginatedInsights.length === 0 ? (
                <Card className="p-10 text-center text-slate-500 text-sm">
                  Nenhum insight encontrado. Clique em <strong>Gerar Insight de Equipe / Grupo</strong> acima para criar o primeiro diagnóstico!
                </Card>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {paginatedInsights.map((ins) => {
                    const isExpanded = Boolean(expandedInsightIds[ins.id])
                    const isLong = ins.insightText.length > 280 || ins.insightText.split('\n').length > 4
                    const is360 = ins.activityTitle.startsWith('Análise 360°')
                    return (
                    <Card
                      key={ins.id}
                      className={`p-5 flex flex-col justify-between gap-3 border-l-4 ${
                        is360 ? 'border-l-indigo-600' : 'border-l-purple-600'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="info">{ins.userName || 'Equipe Geral'}</Badge>
                              {is360 && <Badge variant="success">Análise 360°</Badge>}
                              <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                                <Calendar className="w-3 h-3" /> {formatBrazilDateTime(ins.createdAt)}
                              </span>
                            </div>
                            <h4 className="font-bold text-slate-900 text-sm mt-1.5 line-clamp-2">
                              {ins.activityTitle}
                            </h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const updated = deleteActivityInsight(ins.id)
                              setSavedInsightsList(updated)
                              showToast('Insight removido', { type: 'info' })
                            }}
                            title="Excluir Insight"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-200 text-xs text-slate-800 leading-relaxed space-y-2">
                          <div className={`whitespace-pre-line ${!isExpanded && isLong ? 'line-clamp-5' : ''}`}>
                            {ins.insightText}
                          </div>
                          {isLong && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedInsightIds((prev) => ({ ...prev, [ins.id]: !isExpanded }))
                              }
                              className="text-[11px] font-bold text-purple-700 hover:text-purple-900 hover:underline"
                            >
                              {isExpanded ? 'Recolher diagnóstico ▲' : 'Ler diagnóstico completo ▼'}
                            </button>
                          )}
                        </div>

                        {ins.wrongQuestionsSummary.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-bold text-red-700">
                              Principais pontos de atenção ({ins.wrongQuestionsSummary.length}):
                            </p>
                            <ul className="list-disc pl-4 text-xs text-slate-600 space-y-0.5">
                              {ins.wrongQuestionsSummary.slice(0, 3).map((wq, i) => (
                                <li key={i} className="line-clamp-2">{wq}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex justify-end">
                        <Button size="sm" onClick={() => handleCreateReinforcementActivity(ins)}>
                          <Zap className="w-3.5 h-3.5 mr-1.5" /> Criar Atividade de Reforço
                        </Button>
                      </div>
                    </Card>
                    )
                  })}
                </div>
              )}

              {/* Controles de Paginação */}
              {totalInsightPages > 1 && (
                <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                  <span className="text-xs text-slate-500">
                    Exibindo {paginatedInsights.length} de {filteredInsights.length} insights
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={safePage <= 1}
                      onClick={() => setInsightPage((p) => Math.max(1, p - 1))}
                    >
                      Anterior
                    </Button>
                    <span className="text-xs font-semibold text-slate-700 px-2">
                      {safePage} / {totalInsightPages}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={safePage >= totalInsightPages}
                      onClick={() => setInsightPage((p) => Math.min(totalInsightPages, p + 1))}
                    >
                      Próxima
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )
        })()
      )}

      {/* Modal: Detalhes Completos do Usuário (Métricas + Atividades Respondidas) */}
      {selectedUserDetails && (() => {
        const u = selectedUserDetails
        const counters = getUserCounters(u)
        const userActivities = [
          ...(userRealAttemptsMap[u.id] || []),
          ...getAnsweredActivitiesForUser(u),
        ]
        return (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <Card className="w-full max-w-3xl p-6 max-h-[90vh] overflow-y-auto space-y-5">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3.5">
                  {resolveMediaUrl(u.photoUrl) ? (
                    <img
                      src={resolveMediaUrl(u.photoUrl)}
                      alt={u.fullName}
                      className="w-14 h-14 rounded-2xl object-cover border border-slate-200"
                    />
                  ) : (
                    <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-2xl flex items-center justify-center text-white text-xl font-bold">
                      {u.fullName.charAt(0)}
                    </div>
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-slate-900">{u.fullName}</h3>
                      <Badge variant={normalizeRole(u.role) === 'Admin' ? 'info' : 'default'}>
                        {normalizeRole(u.role) === 'Admin' ? 'Admin' : 'Comum'}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500">{u.email}</p>
                    {u.createdAt && (
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Cadastrado em {formatBrazilDateTime(u.createdAt)}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => setSelectedUserDetails(null)}
                  className="text-slate-400 hover:text-slate-700 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Métricas detalhadas (antes poluíam cada linha da listagem) */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <p className="text-lg font-extrabold text-amber-800">{u.nexPoints}</p>
                  <p className="text-[11px] text-amber-700 font-medium">NexPoints</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-lg font-bold text-slate-900">{counters.activities}</p>
                  <p className="text-[11px] text-slate-500">Atividades Resp.</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-lg font-bold text-slate-900">{counters.articles}</p>
                  <p className="text-[11px] text-slate-500">Artigos Publ.</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-lg font-bold text-slate-900">{counters.caseStudies}</p>
                  <p className="text-[11px] text-slate-500">Estudos de Caso</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-lg font-bold text-slate-900">{counters.processes}</p>
                  <p className="text-[11px] text-slate-500">Processos Publ.</p>
                </div>
              </div>

              {/* Análise 360° Completa do Colaborador (5 últimas atividades + Fórum + Frequência + Ranking) */}
              {normalizeRole(u.role) !== 'Admin' && (() => {
                const profileReport = userProfileInsightMap[u.id]
                return (
                  <div className="p-4 rounded-xl bg-gradient-to-br from-indigo-50 via-purple-50 to-white border border-indigo-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-indigo-950 flex items-center gap-1.5">
                          <Brain className="w-4 h-4 text-indigo-600" /> Insight Completo 360° do Colaborador (IA)
                        </h4>
                        <p className="text-[11px] text-indigo-800/80">
                          Analisa as 5 últimas atividades, posição no ranking, frequência/ofensiva, colaboração no Fórum e contribuições na plataforma.
                        </p>
                      </div>
                      <Button
                        size="sm"
                        disabled={isGeneratingProfileInsight}
                        onClick={() => handleGenerateUserProfileInsight(u)}
                        className="shrink-0"
                      >
                        {isGeneratingProfileInsight ? (
                          'Analisando Perfil...'
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5 mr-1.5" /> Gerar Insight 360°
                          </>
                        )}
                      </Button>
                    </div>

                    {profileReport && (
                      <div className="space-y-3 pt-2 border-t border-indigo-200/70">
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                          <div className="p-2 rounded-lg bg-white border border-indigo-100">
                            <p className="text-xs font-extrabold text-indigo-700">
                              {profileReport.summary.rankPosition > 0
                                ? `#${profileReport.summary.rankPosition}/${profileReport.summary.totalRankedUsers}`
                                : '-'}
                            </p>
                            <p className="text-[10px] text-slate-500">Ranking</p>
                          </div>
                          <div className="p-2 rounded-lg bg-white border border-indigo-100">
                            <p className="text-xs font-extrabold text-emerald-700">
                              {profileReport.summary.averageRecentScore}% ({profileReport.summary.recentActivitiesCount})
                            </p>
                            <p className="text-[10px] text-slate-500">Média 5 Últimas</p>
                          </div>
                          <div className="p-2 rounded-lg bg-white border border-indigo-100">
                            <p className="text-xs font-extrabold text-orange-600">
                              {profileReport.summary.currentStreak}d (máx {profileReport.summary.longestStreak}d)
                            </p>
                            <p className="text-[10px] text-slate-500">Ofensiva</p>
                          </div>
                          <div className="p-2 rounded-lg bg-white border border-indigo-100">
                            <p className="text-xs font-extrabold text-blue-700">
                              {profileReport.summary.activeDaysLast30} dias
                            </p>
                            <p className="text-[10px] text-slate-500">Ativo (30d)</p>
                          </div>
                          <div className="p-2 rounded-lg bg-white border border-indigo-100">
                            <p className="text-xs font-extrabold text-purple-700">
                              {profileReport.summary.forumQuestionsCount}P / {profileReport.summary.forumCommentsCount}R
                            </p>
                            <p className="text-[10px] text-slate-500">Fórum</p>
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-white border border-indigo-200 text-xs text-slate-800 leading-relaxed whitespace-pre-line max-h-64 overflow-y-auto">
                          {profileReport.insight}
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-indigo-700">
                          <span>Diagnóstico salvo automaticamente na aba Insights de IA.</span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUserDetails(null)
                              setActiveTab('insights')
                            }}
                            className="font-bold hover:underline"
                          >
                            Ver na aba Insights →
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })()}

              {/* Atividades Respondidas */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <ClipboardList className="w-4 h-4" /> Atividades Respondidas ({userActivities.length}) — Clique para auditar respostas e gerar Insight IA:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {userActivities.map((act) => {
                    const savedInsight = activitySavedInsightsMap[act.id]
                    return (
                      <div
                        key={act.id}
                        onClick={() => {
                          setAiInsightDraft(savedInsight || '')
                          setSelectedActivityModal({ user: u, activity: act })
                        }}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-blue-400 cursor-pointer transition-all space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="info">{act.category}</Badge>
                          <span className="text-xs font-bold text-emerald-700">{act.score}</span>
                        </div>
                        <h4 className="font-bold text-sm text-slate-900">{act.title}</h4>
                        <p className="text-[11px] text-slate-500">
                          Concluída em {act.completedAt} • +{act.xpEarned} NexP
                        </p>
                        {savedInsight && (
                          <div className="p-2 rounded-lg bg-purple-50 border border-purple-200 text-[11px] text-purple-900 line-clamp-2">
                            <strong>Insight IA:</strong> {savedInsight}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-200">
                <Button variant="outline" onClick={() => setSelectedUserDetails(null)}>
                  Fechar Detalhes
                </Button>
              </div>
            </Card>
          </div>
        )
      })()}

      {/* Modal: Gerar Insight de Grupo ou Equipe Inteira com IA */}
      {showTeamInsightModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <Card className="w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-purple-600" /> Gerar Insight com IA (Equipe / Grupo)
              </h3>
              <button
                type="button"
                onClick={() => setShowTeamInsightModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGenerateTeamInsight} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTeamInsightScope('all')}
                  className={`p-3 rounded-xl border text-xs font-bold text-left transition-colors ${
                    teamInsightScope === 'all'
                      ? 'border-purple-500 bg-purple-50 text-purple-900'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <p>Equipe Inteira</p>
                  <p className="text-[11px] font-normal mt-0.5 opacity-80">
                    Analisa todos os colaboradores comuns
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setTeamInsightScope('group')}
                  className={`p-3 rounded-xl border text-xs font-bold text-left transition-colors ${
                    teamInsightScope === 'group'
                      ? 'border-purple-500 bg-purple-50 text-purple-900'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <p>Grupo Personalizado</p>
                  <p className="text-[11px] font-normal mt-0.5 opacity-80">
                    Escolha colaboradores específicos
                  </p>
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome do Grupo / Análise (opcional)
                </label>
                <input
                  type="text"
                  value={teamGroupName}
                  onChange={(e) => setTeamGroupName(e.target.value)}
                  placeholder={
                    teamInsightScope === 'all'
                      ? 'Ex.: Equipe Geral — Dezembro'
                      : 'Ex.: Time de Operações / Turma Onboarding'
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {teamInsightScope === 'group' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Selecione os Colaboradores ({teamSelectedUserIds.length} selecionado(s))
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setTeamSelectedUserIds(
                          (users || []).filter((u) => normalizeRole(u.role) === 'Common').map((u) => u.id)
                        )
                      }
                      className="text-xs font-semibold text-purple-600 hover:underline"
                    >
                      Selecionar Todos
                    </button>
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-1.5 border border-slate-200 rounded-lg p-2">
                    {(users || [])
                      .filter((u) => normalizeRole(u.role) === 'Common')
                      .map((u) => {
                        const checked = teamSelectedUserIds.includes(u.id)
                        return (
                          <label
                            key={u.id}
                            className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-50 cursor-pointer text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setTeamSelectedUserIds((prev) =>
                                  checked ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                                )
                              }
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">{u.fullName}</p>
                              <p className="text-[11px] text-slate-500 truncate">{u.email}</p>
                            </div>
                          </label>
                        )
                      })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={() => setShowTeamInsightModal(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isGeneratingTeamInsight}>
                  {isGeneratingTeamInsight ? 'Analisando com IA...' : 'Gerar Diagnóstico IA'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Modal: Respostas da Atividade + Botão IA para Gerar e Salvar Insights */}
      {selectedActivityModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <Card className="w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <Badge variant="info">{selectedActivityModal.activity.category}</Badge>
                <h3 className="text-lg font-bold text-slate-900 mt-1">
                  {selectedActivityModal.activity.title}
                </h3>
                <p className="text-xs text-slate-500">
                  Respostas de <strong>{selectedActivityModal.user.fullName}</strong> • Desempenho:{' '}
                  <strong>{selectedActivityModal.activity.score}</strong>
                </p>
              </div>
              <button
                onClick={() => setSelectedActivityModal(null)}
                className="text-slate-400 hover:text-slate-700 text-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              {selectedActivityModal.activity.qaList.map((qa, idx) => (
                <div
                  key={idx}
                  className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                    qa.isCorrect ? 'bg-emerald-50/50 border-emerald-200' : 'bg-red-50/50 border-red-200'
                  }`}
                >
                  <p className="font-bold text-slate-900">
                    {idx + 1}. {qa.question}
                  </p>
                  <p className={`inline-flex items-center gap-1.5 ${qa.isCorrect ? 'text-emerald-800' : 'text-red-700'}`}>
                    <strong>Resposta do usuário:</strong> {qa.userAnswer}{' '}
                    {qa.isCorrect ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-600" />
                    )}
                  </p>
                  {!qa.isCorrect && (
                    <p className="text-slate-600">
                      <strong>Gabarito esperado:</strong> {qa.correctAnswer}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* AI Insight Generator & Saver */}
            <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-purple-950 flex items-center gap-2">
                  <Brain className="w-4 h-4 text-purple-700" /> Análise e Insights de Inteligência Artificial
                </h4>
                <Button size="sm" onClick={handleGenerateAiInsight} disabled={isGeneratingAi}>
                  {isGeneratingAi ? (
                    'Gerando Insights...'
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 mr-1.5" /> Gerar Insights com IA
                    </>
                  )}
                </Button>
              </div>

              <textarea
                rows={3}
                value={aiInsightDraft}
                onChange={(e) => setAiInsightDraft(e.target.value)}
                placeholder="Clique em 'Gerar Insights com IA' ou escreva observações pedagógicas sobre esta atividade..."
                className="w-full p-3 text-xs border border-purple-300 rounded-lg bg-white text-slate-800"
              />

              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    handleSaveAiInsight()
                    setSelectedActivityModal(null)
                  }}
                  disabled={!aiInsightDraft.trim()}
                >
                  <Save className="w-4 h-4 mr-1.5" /> Salvar Insight na Atividade e na Aba de Aprendizagem
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Create/Edit User Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-slate-200">
              <h2 className="text-xl font-bold text-slate-900">
                {editingUser ? 'Editar Usuário' : 'Novo Usuário'}
              </h2>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nome completo</label>
                <input
                  type="text"
                  value={newUser.fullName}
                  onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                  required
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">E-mail</label>
                <input
                  type="email"
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  required
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <ImageUploadField
                label="Foto do Usuário (opcional)"
                value={newUser.photoUrl}
                onChange={(url) => setNewUser((prev) => ({ ...prev, photoUrl: url }))}
                uploadLabel="Enviar Foto"
                emptyText="Nenhuma foto enviada"
                shape="circle"
              />
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-slate-700">
                    {editingUser ? 'Nova Senha Temporária (opcional)' : 'Senha Inicial Temporária'}
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={generateTempPassword}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md inline-flex items-center gap-1"
                    >
                      <KeyRound className="w-3.5 h-3.5" /> Gerar Senha
                    </button>
                    {newUser.password && (
                      <button
                        type="button"
                        onClick={handleCopyPassword}
                        className="text-xs font-medium text-slate-600 bg-slate-100 px-2 py-1 rounded-md inline-flex items-center gap-1"
                      >
                        {copiedPassword ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Copiada!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Copiar
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={newUser.password}
                    onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                    required={!editingUser}
                    minLength={editingUser ? undefined : 8}
                    placeholder={
                      editingUser
                        ? 'Deixe em branco para manter a senha atual'
                        : 'Mín. 8 chars, 1 maiúscula, 1 número e 1 especial'
                    }
                    className="w-full px-4 py-2.5 pr-16 border border-slate-200 rounded-lg text-sm font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Regra: mínimo 8 caracteres, 1 letra maiúscula, 1 número e 1 caractere especial.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nível de acesso</label>
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value as 'Common' | 'Admin' })}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm bg-white"
                >
                  <option value="Common">Usuário Comum</option>
                  <option value="Admin">Administrador</option>
                </select>
              </div>
              <div className="flex gap-3 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" className="flex-1" disabled={isCreating}>
                  {isCreating ? 'Salvando...' : editingUser ? 'Salvar Alterações' : 'Criar Usuário'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
