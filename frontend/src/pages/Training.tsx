import { useState, useEffect } from 'react'
import {
  Lightbulb,
  PenTool,
  Zap,
  HelpCircle,
  Play,
  Trophy,
  BookOpen,
  Users,
  X,
  RefreshCw,
  Trash2,
  CheckCircle2,
  XCircle,
  BarChart3,
  Calendar,
  GripVertical,
  ArrowUp,
  ArrowDown,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useUser } from '../contexts/UserContext'
import {
  quizzesApi,
  ranksApi,
  badgesApi,
  processesApi,
  caseStudiesApi,
  usersApi,
  formatBrazilDateTime,
  QuizDto,
  QuizMetricsDto,
  QuizSubmissionResult,
  QuestionTypeCode,
  Badge as BadgeType,
} from '../services/api'
import { useApi } from '../hooks/useApi'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import Badge from '../components/ui/Badge'
import { showToast, showConfirm } from '../utils/toast'

export default function Training() {
  const { user, token } = useAuth()
  const { badges, refreshAll, isLoading: userLoading } = useUser()
  const [activeTab, setActiveTab] = useState('Todos')
  const [knowledgeBase, setKnowledgeBase] = useState('Política de Privacidade 2024')
  const [activityType, setActivityType] = useState('Múltipla Escolha (Quiz)')
  const [isGenerating, setIsGenerating] = useState(false)
  const [showAiGenerator, setShowAiGenerator] = useState(false)

  const isAdmin = user?.role === 'Admin'
  const [kbSearchQuery, setKbSearchQuery] = useState('')
  const [kbSources, setKbSources] = useState<
    { id: string; title: string; typeTag: string; categoryTag: string }[]
  >([
    { id: 'kb-1', title: 'Política de Privacidade 2024', typeTag: 'Processo', categoryTag: 'Segurança' },
    { id: 'kb-2', title: 'Guia de Estilo Editorial', typeTag: 'Artigo', categoryTag: 'Editorial' },
    { id: 'kb-3', title: 'Processos Internos e LGPD', typeTag: 'Processo', categoryTag: 'Compliance' },
    { id: 'kb-4', title: 'Resolução de Erros de APIs', typeTag: 'Estudo de Caso', categoryTag: 'Tecnologia' },
  ])
  const [technicalLevel, setTechnicalLevel] = useState<'Iniciante' | 'Intermediário' | 'Avançado'>('Intermediário')
  const [customXp, setCustomXp] = useState(50)

  // Manual Activity / Multi-Question Quiz Creation Modal (Admin — suporta todos os tipos + misto)
  type ManualQuestionDraft = {
    questionType: QuestionTypeCode
    questionText: string
    options: string[]
    correctIndex: number
  }

  const createManualQuestion = (type: QuestionTypeCode): ManualQuestionDraft => {
    if (type === 'tf') {
      return { questionType: 'tf', questionText: '', options: ['Verdadeiro', 'Falso'], correctIndex: 0 }
    }
    if (type === 'open') {
      return { questionType: 'open', questionText: '', options: [''], correctIndex: 0 }
    }
    if (type === 'fill') {
      return { questionType: 'fill', questionText: '', options: ['', '', '', ''], correctIndex: 0 }
    }
    if (type === 'drag') {
      return { questionType: 'drag', questionText: '', options: ['', '', '', ''], correctIndex: 0 }
    }
    return { questionType: 'mc', questionText: '', options: ['', '', '', ''], correctIndex: 0 }
  }

  const QUESTION_TYPE_LABELS: Record<QuestionTypeCode, string> = {
    mc: 'Múltipla Escolha',
    tf: 'Verdadeiro ou Falso',
    open: 'Pergunta Aberta (Dissertativa)',
    fill: 'Preencher Lacunas',
    drag: 'Arrastar e Soltar',
  }

  const [showManualModal, setShowManualModal] = useState(false)
  const [manualTitle, setManualTitle] = useState('')
  const [manualDesc, setManualDesc] = useState('')
  const [manualNewQuestionType, setManualNewQuestionType] = useState<QuestionTypeCode>('mc')
  const [manualQuestions, setManualQuestions] = useState<ManualQuestionDraft[]>([
    createManualQuestion('mc'),
  ])

  // Real Quizzes from Database (/api/quizzes) & Interactive Quiz Player Modal
  const [quizzesList, setQuizzesList] = useState<QuizDto[]>([])
  const [quizzesLoading, setQuizzesLoading] = useState(false)
  const [activeQuizModal, setActiveQuizModal] = useState<QuizDto | null>(null)
  const [quizAnswers, setQuizAnswers] = useState<Record<string, { optionId?: string; text?: string }>>({})
  const [dragOrders, setDragOrders] = useState<Record<string, string[]>>({})
  const [draggedItem, setDraggedItem] = useState<{ questionId: string; index: number } | null>(null)
  const [quizResult, setQuizResult] = useState<QuizSubmissionResult | null>(null)
  const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false)

  // Bulk User Assignment & Bulk Delete (Admin)
  const [showAssignUsersModal, setShowAssignUsersModal] = useState(false)
  const [allUsersList, setAllUsersList] = useState<{ id: string; fullName: string; email: string }[]>([])
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([])
  const [assignToast, setAssignToast] = useState<string | null>(null)
  const [selectedQuizIds, setSelectedQuizIds] = useState<string[]>([])
  const [isBulkDeleting, setIsBulkDeleting] = useState(false)

  // Activity List Filters
  const [activitySearch, setActivitySearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('Todas')
  const [typeFilter, setTypeFilter] = useState('Todos')
  const [assignedUserFilter, setAssignedUserFilter] = useState('Todos')
  const [adminQuizModalTab, setAdminQuizModalTab] = useState<'questions' | 'details'>('questions')
  const [quizMetrics, setQuizMetrics] = useState<QuizMetricsDto | null>(null)
  const [metricsLoading, setMetricsLoading] = useState(false)

  // Full Ranking Modal + All Badges Modal
  const [showAllRankingModal, setShowAllRankingModal] = useState(false)
  const [rankingSearch, setRankingSearch] = useState('')
  const [rankingPage, setRankingPage] = useState(1)
  const [showAllBadgesModal, setShowAllBadgesModal] = useState(false)
  const [allBadgesCatalog, setAllBadgesCatalog] = useState<BadgeType[]>([])

  const loadQuizzes = async () => {
    setQuizzesLoading(true)
    try {
      const qData = await quizzesApi.getAll(token || undefined)
      if (qData) setQuizzesList(qData)
    } catch {
      // fallback handled
    } finally {
      setQuizzesLoading(false)
    }
  }

  useEffect(() => {
    loadQuizzes()
    Promise.allSettled([
      processesApi.getAll(token || undefined),
      caseStudiesApi.getAll(token || undefined),
      badgesApi.getAll(token || undefined),
      isAdmin ? usersApi.getAll(token || undefined) : Promise.resolve([]),
    ]).then(([procRes, csRes, badgeRes, usrRes]) => {
      const combined: { id: string; title: string; typeTag: string; categoryTag: string }[] = []
      if (procRes.status === 'fulfilled' && procRes.value) {
        procRes.value.forEach((p) =>
          combined.push({
            id: `p-${p.id}`,
            title: p.title,
            typeTag: 'Processo',
            categoryTag: p.category || 'Geral',
          })
        )
      }
      if (csRes.status === 'fulfilled' && csRes.value) {
        csRes.value.forEach((c) =>
          combined.push({
            id: `c-${c.id}`,
            title: c.title,
            typeTag: c.type === 1 ? 'Artigo' : c.type === 2 ? 'Erro Comum' : 'Estudo de Caso',
            categoryTag: c.categoryName || 'Geral',
          })
        )
      }
      if (combined.length > 0) {
        setKbSources(combined)
        setKnowledgeBase((prev) =>
          combined.some((item) => item.title === prev) ? prev : combined[0].title
        )
      }
      if (badgeRes.status === 'fulfilled' && badgeRes.value) {
        setAllBadgesCatalog(badgeRes.value)
      }
      if (usrRes.status === 'fulfilled' && Array.isArray(usrRes.value)) {
        setAllUsersList(usrRes.value)
      }
    })
  }, [token, isAdmin])

  const { data: leaderboard, refetch: refetchLeaderboard } = useApi(
    () => ranksApi.getLeaderboard(token || undefined),
    [token]
  )

  const selectedKbMeta = kbSources.find((k) => k.title === knowledgeBase) || kbSources[0]
  const filteredKbSources = kbSources
    .filter((k) => !kbSearchQuery.trim() || k.title.toLowerCase().includes(kbSearchQuery.toLowerCase()))
    .slice(0, 10)

  const handleGenerateTraining = async () => {
    if (!isAdmin || isGenerating) return
    setIsGenerating(true)

    const lvlNum = technicalLevel === 'Iniciante' ? 0 : technicalLevel === 'Intermediário' ? 1 : 2
    const kbMeta = kbSources.find((k) => k.title === knowledgeBase)

    try {
      const response = await quizzesApi.generateWithAi(
        {
          topicTitle: knowledgeBase,
          category: kbMeta?.categoryTag || 'Geral',
          modality: activityType,
          level: lvlNum,
          xpAmount: customXp,
          saveToDatabase: true,
        },
        token || undefined
      )
      const createdQuiz = 'quiz' in response ? response.quiz : response
      const usedGemini = 'usedGemini' in response ? response.usedGemini : false
      await loadQuizzes()
      showToast(
        usedGemini ? 'Atividade gerada com Gemini IA!' : 'Atividade gerada com modelo padrão!',
        {
          type: 'success',
          subtitle: `"${createdQuiz.title}" foi salva e aberta para revisão.`,
        }
      )
      handleOpenQuizPlayer(createdQuiz)
    } catch (err) {
      showToast('Erro ao gerar atividade com IA.', {
        type: 'error',
        subtitle: err instanceof Error ? err.message : 'Verifique a conexão com o servidor.',
      })
    } finally {
      setIsGenerating(false)
    }
  }

  const getModalityKind = (modality?: string, optionsCount = 4): 'open' | 'drag' | 'fill' | 'tf' | 'mc' => {
    const m = (modality || '').toLowerCase()
    if (m.includes('aberta') || m.includes('dissertativa') || optionsCount === 0) return 'open'
    if (m.includes('arrastar')) return 'drag'
    if (m.includes('lacuna')) return 'fill'
    if (m.includes('verdadeiro')) return 'tf'
    return 'mc'
  }

  const extractDragSteps = (q: QuizDto['questions'][number]): string[] => {
    const target = q.options.find((o) => o.isCorrect)?.optionText || q.options[0]?.optionText || ''
    const parts = target
      .split(/\s*(?:→|->|\|)\s*/)
      .map((s) => s.replace(/^\d+[º°.)\-]\s*/, '').trim())
      .filter(Boolean)
    if (parts.length >= 2) return parts
    if (q.options.length >= 2) {
      return q.options.map((o) => o.optionText.replace(/^\d+[º°.)\-]\s*/, '').trim()).filter(Boolean)
    }
    return target ? [target] : []
  }

  const shuffleDistinct = (items: string[]): string[] => {
    if (items.length <= 1) return [...items]
    const copy = [...items]
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    // Garante que a ordem inicial embaralhada não seja idêntica ao gabarito
    if (copy.every((val, idx) => val === items[idx])) {
      const first = copy.shift()!
      copy.push(first)
    }
    return copy
  }

  const reorderDragSteps = (questionId: string, fromIdx: number, toIdx: number) => {
    setDragOrders((prev) => {
      const current = [...(prev[questionId] || [])]
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= current.length || toIdx >= current.length || fromIdx === toIdx) {
        return prev
      }
      const [moved] = current.splice(fromIdx, 1)
      current.splice(toIdx, 0, moved)
      setQuizAnswers((ans) => ({
        ...ans,
        [questionId]: { text: current.join(' → ') },
      }))
      return { ...prev, [questionId]: current }
    })
  }

  const getQuestionKind = (
    q: QuizDto['questions'][number],
    quizModality?: string
  ): QuestionTypeCode => {
    if (q.questionType && ['mc', 'tf', 'open', 'fill', 'drag'].includes(q.questionType)) {
      if (q.questionType === 'mc' && q.options.length === 1 && q.options[0]?.optionText.includes('→')) {
        return 'drag'
      }
      return q.questionType
    }
    if (q.options.length === 1 && q.options[0]?.optionText.includes('→')) {
      return 'drag'
    }
    return getModalityKind(quizModality, q.options.length)
  }

  const handleOpenQuizPlayer = async (quiz: QuizDto) => {
    setActiveQuizModal(quiz)
    const initialAnswers: Record<string, { optionId?: string; text?: string }> = {}
    const initialDragOrders: Record<string, string[]> = {}

    quiz.questions.forEach((q) => {
      if (getQuestionKind(q, quiz.modality) === 'drag') {
        const steps = extractDragSteps(q)
        const shuffled = shuffleDistinct(steps)
        initialDragOrders[q.id] = shuffled
        initialAnswers[q.id] = { text: shuffled.join(' → ') }
      }
    })

    setDragOrders(initialDragOrders)
    setQuizAnswers(initialAnswers)
    setQuizResult(null)
    setAdminQuizModalTab('questions')
    setQuizMetrics(null)
    if (isAdmin) {
      setMetricsLoading(true)
      try {
        const m = await quizzesApi.getMetrics(quiz.id, token || undefined)
        setQuizMetrics(m)
      } catch {
        setQuizMetrics(null)
      } finally {
        setMetricsLoading(false)
      }
    }
  }

  const handleSubmitActiveQuiz = async () => {
    if (!activeQuizModal || isSubmittingQuiz) return
    setIsSubmittingQuiz(true)
    try {
      const formattedAnswers = activeQuizModal.questions.map((q) => ({
        questionId: q.id,
        selectedOptionId: quizAnswers[q.id]?.optionId,
        answerText: quizAnswers[q.id]?.text,
      }))
      const res = await quizzesApi.submit(
        activeQuizModal.id,
        {
          userId: user?.id,
          answers: formattedAnswers,
        },
        token || undefined
      )
      setQuizResult(res)
      if (!isAdmin && res.xpEarned > 0) {
        showToast(`Atividade concluída (${res.scorePercentage}% de acerto)!`, {
          type: 'success',
          subtitle: `+${res.xpEarned} NexPoints enviados para aprovação do Administrador.`,
        })
      } else {
        showToast(`Atividade finalizada: ${res.scorePercentage}% de acerto`, { type: 'info' })
      }
      await refreshAll()
      refetchLeaderboard()
      await loadQuizzes()
    } catch (err) {
      showToast('Erro ao enviar respostas da atividade.', {
        type: 'error',
        subtitle: err instanceof Error ? err.message : 'Tente novamente em instantes.',
      })
    } finally {
      setIsSubmittingQuiz(false)
    }
  }

  const filteredQuizzes = [...quizzesList]
    .filter((q) => {
      if (activeTab === 'Quizzes' && q.level !== 0) return false
      if (activeTab === 'Abertas' && q.level < 1) return false
      if (categoryFilter !== 'Todas' && q.category !== categoryFilter) return false
      if (typeFilter !== 'Todos') {
        const modLower = q.modality.toLowerCase()
        const filterLower = typeFilter.toLowerCase()
        if (filterLower === 'dissertativa') {
          if (!modLower.includes('dissertativa') && !modLower.includes('aberta')) return false
        } else if (!modLower.includes(filterLower)) {
          return false
        }
      }
      if (isAdmin && assignedUserFilter !== 'Todos') {
        if (!(q.assignedUserIds || []).includes(assignedUserFilter)) {
          return false
        }
      }
      if (activitySearch.trim()) {
        const s = activitySearch.toLowerCase()
        if (
          !q.title.toLowerCase().includes(s) &&
          !q.description.toLowerCase().includes(s) &&
          !q.sourceTitle.toLowerCase().includes(s)
        ) {
          return false
        }
      }
      return true
    })
    .sort((a, b) => {
      const toMs = (raw?: string) => {
        if (!raw) return 0
        const s = raw.trim()
        const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s)
        const normalized = !hasTz && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) ? `${s}Z` : s
        const t = new Date(normalized).getTime()
        return Number.isNaN(t) ? 0 : t
      }
      return toMs(b.createdAt) - toMs(a.createdAt)
    })

  if (userLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-slate-500">Carregando dados...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500 uppercase tracking-wide mb-1">Central de Aprendizado</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            {isAdmin ? 'Gestão de Atividades e Treinamentos' : 'Atividades e Treinamentos'}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-1">
            {isAdmin
              ? 'Gerencie atividades, filtre por colaboradores atribuídos e acompanhe métricas de aprovação.'
              : 'Aprimore suas competências, realize quizzes interativos e ganhe pontos de experiência.'}
          </p>
        </div>
      </div>

      {/* Botão Flutuante Animado (Lâmpada Azul) que expande "Gerar Atividade com IA" ao passar o mouse */}
      {isAdmin && (
        <button
          type="button"
          onClick={() => {
            setShowAiGenerator((prev) => {
              const next = !prev
              if (next) {
                const mainEl = document.querySelector('main')
                if (mainEl) mainEl.scrollTo({ top: 0, behavior: 'smooth' })
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }
              return next
            })
          }}
          aria-expanded={showAiGenerator}
          aria-label="Gerar Atividade com IA"
          className="fixed bottom-6 right-6 z-40 group animate-float-gentle inline-flex items-center justify-center h-14 px-4 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-xl shadow-blue-600/40 ring-4 ring-blue-500/20 transition-all duration-300 cursor-pointer"
        >
          <Lightbulb className="w-6 h-6 shrink-0 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110" />
          <span className="max-w-0 opacity-0 overflow-hidden whitespace-nowrap text-sm font-bold transition-all duration-300 ease-out group-hover:max-w-[220px] group-hover:opacity-100 group-hover:ml-2.5">
            {showAiGenerator ? 'Fechar Gerador IA' : 'Gerar Atividade com IA'}
          </span>
        </button>
      )}

      {/* Painel Retrátil Animado na Própria Página: Gerador de Treinamentos com IA (Apenas Admin) */}
      {isAdmin && (
        <div
          className={`grid transition-all duration-300 ease-out ${
            showAiGenerator
              ? 'grid-rows-[1fr] opacity-100'
              : 'grid-rows-[0fr] opacity-0 pointer-events-none -mt-6'
          }`}
        >
          <div className="overflow-hidden">
            <Card className="p-6 border-blue-200 bg-gradient-to-br from-white to-blue-50/40 shadow-sm">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center shrink-0">
                    <Lightbulb className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">Gerador de Treinamentos com IA</h3>
                    <p className="text-sm text-slate-500">Crie desafios e perguntas personalizadas a partir dos documentos internos.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAiGenerator(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                  title="Recolher"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-medium text-slate-700">
                      Base de Conhecimento (10 primeiros registros)
                    </label>
                    {selectedKbMeta && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                        {selectedKbMeta.typeTag} • {selectedKbMeta.categoryTag}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={kbSearchQuery}
                    onChange={(e) => setKbSearchQuery(e.target.value)}
                    placeholder="Pesquisar item da base pelo nome..."
                    className="w-full px-3 py-1.5 mb-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                  <select
                    value={knowledgeBase}
                    onChange={(e) => setKnowledgeBase(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                  >
                    {filteredKbSources.map((kb) => (
                      <option key={kb.id} value={kb.title}>
                        {kb.title} ({kb.typeTag} - {kb.categoryTag})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Tipo de Atividade</label>
                    <select
                      value={activityType}
                      onChange={(e) => setActivityType(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                    >
                      <option>Múltipla Escolha (Quiz)</option>
                      <option>Misto (Múltiplos Tipos)</option>
                      <option>Perguntas Abertas</option>
                      <option>Arrastar e Soltar</option>
                      <option>Preencher Lacunas</option>
                      <option>Verdadeiro ou Falso</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Nível Técnico</label>
                      <select
                        value={technicalLevel}
                        onChange={(e) => setTechnicalLevel(e.target.value as typeof technicalLevel)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                      >
                        <option value="Iniciante">Iniciante</option>
                        <option value="Intermediário">Intermediário</option>
                        <option value="Avançado">Avançado</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Recompensa (XP)</label>
                      <input
                        type="number"
                        min={10}
                        value={customXp}
                        onChange={(e) => setCustomXp(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <Button className="flex-1" onClick={handleGenerateTraining} disabled={isGenerating}>
                  {isGenerating ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                      Sintetizando atividade com IA...
                    </>
                  ) : (
                    <>
                      <Zap className="w-4 h-4 mr-1.5" /> Gerar Atividade por IA (+{customXp} XP)
                    </>
                  )}
                </Button>
                <Button variant="outline" onClick={() => setShowManualModal(true)}>
                  <PenTool className="w-4 h-4 mr-1.5" /> Criar Atividade Manualmente
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}

      <div className={`grid grid-cols-1 ${isAdmin ? '' : 'lg:grid-cols-3'} gap-6`}>
        {/* Left column */}
        <div className={`${isAdmin ? '' : 'lg:col-span-2'} space-y-6`}>

          {/* Available Trainings / Activities (Sorted Alphabetically + Fixed Height Scroll Container) */}
          <Card className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  {isAdmin ? 'Todas as Atividades Cadastradas (Mais Recentes Primeiro)' : 'Atividades Vinculadas'}
                </h3>
                <p className="text-xs text-slate-500">
                  Container com rolagem interna • Filtre por categoria, tipo ou nível técnico
                </p>
              </div>
              <div className="flex bg-slate-100 rounded-lg p-1">
                {[
                  { id: 'Todos', label: 'Todos Níveis' },
                  { id: 'Quizzes', label: 'Iniciante' },
                  { id: 'Abertas', label: 'Intermediário/Avançado' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                      activeTab === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search & Filters */}
            <div className="flex flex-col sm:flex-row gap-2.5 mb-4">
              <input
                type="text"
                value={activitySearch}
                onChange={(e) => setActivitySearch(e.target.value)}
                placeholder="Pesquisar atividade pelo título ou descrição..."
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="Todas">Todas Categorias</option>
                {Array.from(new Set(quizzesList.map((q) => q.category || 'Geral'))).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="Todos">Todos os Tipos</option>
                <option value="Múltipla Escolha">Múltipla Escolha</option>
                <option value="Dissertativa">Perguntas Abertas / Dissertativa</option>
                <option value="Arrastar e Soltar">Arrastar e Soltar</option>
                <option value="Preencher Lacunas">Preencher Lacunas</option>
                <option value="Verdadeiro ou Falso">Verdadeiro ou Falso</option>
                <option value="Misto">Misto (Múltiplos Tipos)</option>
              </select>
              {isAdmin && (
                <select
                  value={assignedUserFilter}
                  onChange={(e) => setAssignedUserFilter(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white max-w-[200px]"
                  title="Filtrar por colaborador atribuído"
                >
                  <option value="Todos">Todos os Atribuídos</option>
                  {allUsersList.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Barra de Exclusão em Massa (Apenas Admin) */}
            {isAdmin && filteredQuizzes.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={
                      filteredQuizzes.length > 0 &&
                      filteredQuizzes.every((q) => selectedQuizIds.includes(q.id))
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedQuizIds(filteredQuizzes.map((q) => q.id))
                      } else {
                        setSelectedQuizIds([])
                      }
                    }}
                    className="rounded border-slate-300"
                  />
                  <span>
                    Selecionar todas ({filteredQuizzes.length})
                    {selectedQuizIds.length > 0 ? ` • ${selectedQuizIds.length} selecionada(s)` : ''}
                  </span>
                </label>
                {selectedQuizIds.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedQuizIds([])}
                      className="text-xs text-slate-500 hover:underline"
                    >
                      Limpar seleção
                    </button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBulkDeleting}
                      className="text-red-600 border-red-200 hover:bg-red-50 flex items-center gap-1.5"
                      onClick={async () => {
                        const count = selectedQuizIds.length
                        const ok = await showConfirm({
                          title: `Excluir ${count} atividade(s)?`,
                          message: `Tem certeza que deseja excluir permanentemente as ${count} atividades selecionadas? Esta ação não pode ser desfeita.`,
                          confirmText: `Sim, Excluir (${count})`,
                          cancelText: 'Cancelar',
                          variant: 'danger',
                        })
                        if (!ok) return
                        setIsBulkDeleting(true)
                        try {
                          const results = await Promise.allSettled(
                            selectedQuizIds.map((id) => quizzesApi.delete(id, token || undefined))
                          )
                          const deletedCount = results.filter((r) => r.status === 'fulfilled').length
                          setSelectedQuizIds([])
                          await loadQuizzes()
                          showToast(`${deletedCount} atividade(s) excluída(s) com sucesso!`, {
                            type: 'success',
                          })
                        } finally {
                          setIsBulkDeleting(false)
                        }
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {isBulkDeleting
                          ? 'Excluindo...'
                          : `Excluir Selecionadas (${selectedQuizIds.length})`}
                      </span>
                    </Button>
                  </div>
                )}
              </div>
            )}

            {quizzesLoading ? (
              <div className="text-center py-8 text-slate-500">Carregando atividades...</div>
            ) : filteredQuizzes.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">
                Nenhuma atividade encontrada para os filtros selecionados.
              </div>
            ) : (
              <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                {/* Interactive Quizzes from Database */}
                {filteredQuizzes.map((quiz) => (
                  <Card
                    key={quiz.id}
                    onClick={() => handleOpenQuizPlayer(quiz)}
                    className={`p-4 hover:shadow-md hover:border-blue-300 transition-all cursor-pointer group border-l-4 ${
                      isAdmin && selectedQuizIds.includes(quiz.id)
                        ? 'border-l-red-500 bg-red-50/20'
                        : 'border-l-blue-600'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        {isAdmin && (
                          <input
                            type="checkbox"
                            checked={selectedQuizIds.includes(quiz.id)}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              e.stopPropagation()
                              setSelectedQuizIds((prev) =>
                                prev.includes(quiz.id)
                                  ? prev.filter((id) => id !== quiz.id)
                                  : [...prev, quiz.id]
                              )
                            }}
                            title="Selecionar atividade para exclusão em massa"
                            className="w-4 h-4 rounded border-slate-300 shrink-0 cursor-pointer"
                          />
                        )}
                        <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors shrink-0">
                          <HelpCircle className="w-6 h-6" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors truncate">
                              {quiz.title}
                            </h4>
                            <Badge variant="info">{quiz.category}</Badge>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                              {quiz.modality}
                            </span>
                            {!isAdmin && quiz.userCompleted && (
                              <Badge variant="success">Concluído ({quiz.userScore}%)</Badge>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            {quiz.questionsCount} questões • +{quiz.xpAmount} NexP • Base:{' '}
                            <strong>{quiz.sourceTitle}</strong>
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-400">
                            {quiz.createdAt && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="w-3 h-3" /> Criada em {formatBrazilDateTime(quiz.createdAt)}
                              </span>
                            )}
                            {isAdmin && (
                              <span className="text-slate-600 font-medium">
                                • {quiz.assignedUsersCount} vinc. • {quiz.respondentsCount ?? 0} resp. ({quiz.passedCount ?? 0} aprov. / {quiz.failedCount ?? 0} reprov.)
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant={isAdmin ? 'outline' : quiz.userCompleted ? 'outline' : 'primary'}
                        className="shrink-0"
                      >
                        {isAdmin ? (
                          <>
                            <Users className="w-3.5 h-3.5 mr-1.5" /> Gerenciar / Vincular
                          </>
                        ) : quiz.userCompleted ? (
                          'Refazer Atividade'
                        ) : (
                          <>
                            Iniciar Atividade <Play className="w-3.5 h-3.5 ml-1 fill-current" />
                          </>
                        )}
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right column - Apenas Usuário Comum (Ranking agora possui página dedicada /ranking) */}
        {!isAdmin && (
        <div className="space-y-6">
          {/* Recent Achievements (Apenas Usuário Comum — Admin não possui badges pessoais) */}
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">Conquistas Recentes (5)</h3>
                <p className="text-xs text-slate-500">Clique para ver todos os emblemas</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllBadgesModal(true)}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Ver Todos
              </button>
            </div>
            <div className="space-y-2.5 cursor-pointer" onClick={() => setShowAllBadgesModal(true)}>
              {badges && badges.length > 0 ? (
                badges.slice(0, 5).map((badge) => (
                  <div
                    key={badge.id}
                    className="flex items-center gap-3 p-2.5 bg-amber-50/70 border border-amber-200 rounded-xl"
                  >
                    <div className="w-10 h-10 rounded-lg bg-amber-100 flex items-center justify-center text-amber-600 shrink-0">
                      <Trophy className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 truncate">{badge.badgeName}</p>
                      <p className="text-xs text-slate-600 truncate">{badge.badgeDescription}</p>
                    </div>
                  </div>
                ))
              ) : (
                ['Primeiro Treinamento', 'Mestre em Processos', 'Ofensiva 7 Dias', 'Colaborador Ativo'].map((badgeName, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 w-full"
                  >
                    <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>{badgeName}</span>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
        )}
      </div>

      {/* Modal: Criar Quiz / Atividade Manualmente com Múltiplas Questões (Todos os Tipos + Misto) */}
      {showManualModal && isAdmin && (() => {
        const distinctManualTypes = Array.from(new Set(manualQuestions.map((mq) => mq.questionType)))
        const resolvedManualModality =
          distinctManualTypes.length > 1
            ? 'Misto (Múltiplos Tipos)'
            : QUESTION_TYPE_LABELS[distinctManualTypes[0] || 'mc']

        return (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <Card className="w-full max-w-3xl p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-lg font-bold text-slate-900">Criar Nova Atividade Manualmente</h3>
                  <Badge variant={distinctManualTypes.length > 1 ? 'warning' : 'info'}>
                    {resolvedManualModality}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Crie atividades de um único tipo ou misture Múltipla Escolha, Verdadeiro ou Falso, Perguntas Abertas, Preencher Lacunas e Arrastar e Soltar na mesma atividade.
                </p>
              </div>
              <button onClick={() => setShowManualModal(false)} className="text-slate-400 hover:text-slate-700 text-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const lvlNum = technicalLevel === 'Iniciante' ? 0 : technicalLevel === 'Intermediário' ? 1 : 2
                const kbMeta = kbSources.find((k) => k.title === knowledgeBase)

                const builtQuestions = manualQuestions
                  .filter((mq) => mq.questionText.trim())
                  .map((mq) => {
                    const text = mq.questionText.trim()
                    if (mq.questionType === 'tf') {
                      return {
                        questionText: text,
                        questionType: 'tf' as QuestionTypeCode,
                        options: [
                          { optionText: 'Verdadeiro', isCorrect: mq.correctIndex === 0 },
                          { optionText: 'Falso', isCorrect: mq.correctIndex === 1 },
                        ],
                      }
                    }
                    if (mq.questionType === 'open') {
                      const refAnswer = mq.options[0]?.trim() || 'Resposta técnica avaliada conforme conteúdo da base.'
                      return {
                        questionText: text,
                        questionType: 'open' as QuestionTypeCode,
                        options: [{ optionText: refAnswer, isCorrect: true }],
                      }
                    }
                    if (mq.questionType === 'fill') {
                      const qText = text.includes('___') ? text : `${text.replace(/\.$/, '')}: __________.`
                      const cleanOpts = mq.options.map((o) => o.trim()).filter(Boolean)
                      return {
                        questionText: qText,
                        questionType: 'fill' as QuestionTypeCode,
                        options: cleanOpts.map((opt, idx) => ({
                          optionText: opt,
                          isCorrect: idx === 0,
                        })),
                      }
                    }
                    if (mq.questionType === 'drag') {
                      const cleanSteps = mq.options.map((o) => o.trim()).filter(Boolean)
                      return {
                        questionText: text,
                        questionType: 'drag' as QuestionTypeCode,
                        options: [
                          {
                            optionText: cleanSteps.join(' → '),
                            isCorrect: true,
                          },
                        ],
                      }
                    }
                    return {
                      questionText: text,
                      questionType: 'mc' as QuestionTypeCode,
                      options: mq.options
                        .map((o) => o.trim())
                        .filter(Boolean)
                        .map((opt, idx) => ({
                          optionText: opt,
                          isCorrect: idx === mq.correctIndex,
                        })),
                    }
                  })

                if (builtQuestions.length === 0) {
                  showToast('Adicione pelo menos 1 questão preenchida.', { type: 'error' })
                  return
                }

                try {
                  const created = await quizzesApi.create(
                    {
                      title: manualTitle.trim() || `Atividade: ${knowledgeBase}`,
                      description: manualDesc.trim() || `Avaliação técnica sobre ${knowledgeBase}`,
                      category: kbMeta?.categoryTag || 'Geral',
                      modality: resolvedManualModality,
                      sourceTitle: knowledgeBase,
                      xpAmount: customXp,
                      level: lvlNum,
                      activityType: distinctManualTypes.length === 1 && distinctManualTypes[0] === 'open' ? 1 : 0,
                      questions: builtQuestions,
                    },
                    token || undefined
                  )
                  await loadQuizzes()
                  setShowManualModal(false)
                  setManualTitle('')
                  setManualDesc('')
                  setManualQuestions([createManualQuestion('mc')])
                  showToast('Atividade manual publicada com sucesso!', {
                    type: 'success',
                    subtitle: `${created.title} (${resolvedManualModality})`,
                  })
                  handleOpenQuizPlayer(created)
                } catch {
                  // erro exibido pelo apiRequest
                }
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Título da Atividade *</label>
                  <input
                    type="text"
                    required
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="Ex.: Avaliação Prática de Segurança e LGPD"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Base Vinculada</label>
                  <select
                    value={knowledgeBase}
                    onChange={(e) => setKnowledgeBase(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 bg-white rounded-lg text-slate-700"
                  >
                    {kbSources.map((kb) => (
                      <option key={kb.id} value={kb.title}>
                        {kb.title} ({kb.categoryTag})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Descrição / Instruções *</label>
                  <textarea
                    rows={2}
                    required
                    value={manualDesc}
                    onChange={(e) => setManualDesc(e.target.value)}
                    placeholder="Objetivo técnico e orientações para responder a atividade..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nível Técnico</label>
                    <select
                      value={technicalLevel}
                      onChange={(e) => setTechnicalLevel(e.target.value as typeof technicalLevel)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Iniciante">Iniciante</option>
                      <option value="Intermediário">Intermediário</option>
                      <option value="Avançado">Avançado</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Recompensa (NexP)</label>
                    <input
                      type="number"
                      min={10}
                      value={customXp}
                      onChange={(e) => setCustomXp(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                  <h4 className="text-sm font-bold text-slate-900">
                    Questões da Atividade ({manualQuestions.length})
                  </h4>
                  <div className="flex items-center gap-2">
                    <select
                      value={manualNewQuestionType}
                      onChange={(e) => setManualNewQuestionType(e.target.value as QuestionTypeCode)}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-medium text-slate-700"
                      title="Tipo da nova questão a adicionar"
                    >
                      <option value="mc">Múltipla Escolha</option>
                      <option value="tf">Verdadeiro ou Falso</option>
                      <option value="open">Pergunta Aberta (Dissertativa)</option>
                      <option value="fill">Preencher Lacunas</option>
                      <option value="drag">Arrastar e Soltar</option>
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setManualQuestions((prev) => [...prev, createManualQuestion(manualNewQuestionType)])
                      }
                    >
                      + Adicionar Questão
                    </Button>
                  </div>
                </div>

                {manualQuestions.map((mq, qIdx) => (
                  <div key={qIdx} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-blue-700">Questão #{qIdx + 1}</span>
                        <select
                          value={mq.questionType}
                          onChange={(e) => {
                            const nextType = e.target.value as QuestionTypeCode
                            setManualQuestions((prev) =>
                              prev.map((item, i) => {
                                if (i !== qIdx) return item
                                const fresh = createManualQuestion(nextType)
                                return { ...fresh, questionText: item.questionText }
                              })
                            )
                          }}
                          className="px-2.5 py-1 text-xs font-semibold border border-blue-200 bg-blue-50 text-blue-800 rounded-lg"
                        >
                          <option value="mc">Múltipla Escolha</option>
                          <option value="tf">Verdadeiro ou Falso</option>
                          <option value="open">Pergunta Aberta (Dissertativa)</option>
                          <option value="fill">Preencher Lacunas</option>
                          <option value="drag">Arrastar e Soltar</option>
                        </select>
                      </div>
                      {manualQuestions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setManualQuestions((prev) => prev.filter((_, i) => i !== qIdx))
                          }
                          className="text-xs text-red-600 hover:underline"
                        >
                          Remover questão
                        </button>
                      )}
                    </div>

                    {/* Enunciado da questão */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-slate-600">
                          {mq.questionType === 'tf'
                            ? 'Afirmação para julgar como Verdadeira ou Falsa *'
                            : mq.questionType === 'fill'
                            ? 'Frase com lacuna (use __________ onde a palavra deve ser preenchida) *'
                            : mq.questionType === 'drag'
                            ? 'Comando de ordenação (ex.: Ordene as etapas do fluxo na sequência correta) *'
                            : mq.questionType === 'open'
                            ? 'Pergunta dissertativa / aberta *'
                            : 'Enunciado da pergunta *'}
                        </label>
                        {mq.questionType === 'fill' && (
                          <button
                            type="button"
                            onClick={() =>
                              setManualQuestions((prev) =>
                                prev.map((item, i) =>
                                  i === qIdx
                                    ? {
                                        ...item,
                                        questionText: `${item.questionText}${item.questionText && !item.questionText.endsWith(' ') ? ' ' : ''}__________ `,
                                      }
                                    : item
                                )
                              )
                            }
                            className="text-[11px] font-semibold text-blue-600 hover:underline"
                          >
                            + Inserir Lacuna (__________)
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        required
                        value={mq.questionText}
                        onChange={(e) => {
                          const val = e.target.value
                          setManualQuestions((prev) =>
                            prev.map((item, i) => (i === qIdx ? { ...item, questionText: val } : item))
                          )
                        }}
                        placeholder={
                          mq.questionType === 'tf'
                            ? 'Ex.: Toda alteração em produção exige revisão técnica prévia.'
                            : mq.questionType === 'fill'
                            ? 'Ex.: Antes de publicar imagens na web, converta o perfil de cores para __________.'
                            : mq.questionType === 'drag'
                            ? 'Ex.: Arraste e ordene as etapas do atendimento a incidentes:'
                            : mq.questionType === 'open'
                            ? 'Ex.: Explique como isolar credenciais comprometidas seguindo a política de LGPD.'
                            : 'Digite o enunciado da pergunta...'
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                    </div>

                    {/* Campos específicos por tipo de questão */}
                    {mq.questionType === 'mc' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] text-slate-500">
                            Preencha as alternativas e marque o botão de rádio na alternativa correta:
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setManualQuestions((prev) =>
                                prev.map((item, i) =>
                                  i === qIdx ? { ...item, options: [...item.options, ''] } : item
                                )
                              )
                            }
                            className="text-[11px] font-semibold text-blue-600 hover:underline"
                          >
                            + Alternativa
                          </button>
                        </div>
                        {mq.options.map((opt, oIdx) => (
                          <div key={oIdx} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`correct-q-${qIdx}`}
                              checked={mq.correctIndex === oIdx}
                              onChange={() =>
                                setManualQuestions((prev) =>
                                  prev.map((item, i) => (i === qIdx ? { ...item, correctIndex: oIdx } : item))
                                )
                              }
                              title="Marcar como alternativa correta"
                            />
                            <input
                              type="text"
                              required={oIdx < 2}
                              value={opt}
                              onChange={(e) => {
                                const val = e.target.value
                                setManualQuestions((prev) =>
                                  prev.map((item, i) =>
                                    i === qIdx
                                      ? {
                                          ...item,
                                          options: item.options.map((o, j) => (j === oIdx ? val : o)),
                                        }
                                      : item
                                  )
                                )
                              }}
                              placeholder={`Alternativa ${String.fromCharCode(65 + oIdx)}${
                                mq.correctIndex === oIdx ? ' (Correta)' : ''
                              }`}
                              className={`flex-1 px-3 py-1.5 text-xs border rounded-lg ${
                                mq.correctIndex === oIdx
                                  ? 'border-emerald-400 bg-emerald-50/40 font-semibold'
                                  : 'border-slate-300 bg-white'
                              }`}
                            />
                            {mq.options.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setManualQuestions((prev) =>
                                    prev.map((item, i) => {
                                      if (i !== qIdx) return item
                                      const nextOpts = item.options.filter((_, j) => j !== oIdx)
                                      const nextCorrect =
                                        item.correctIndex >= nextOpts.length ? 0 : item.correctIndex
                                      return { ...item, options: nextOpts, correctIndex: nextCorrect }
                                    })
                                  )
                                }
                                className="text-slate-400 hover:text-red-600 px-1"
                                title="Remover alternativa"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {mq.questionType === 'tf' && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] text-slate-500">Selecione qual é o gabarito correto:</p>
                        <div className="grid grid-cols-2 gap-3">
                          {[
                            { idx: 0, label: 'Verdadeiro' },
                            { idx: 1, label: 'Falso' },
                          ].map((tf) => (
                            <button
                              key={tf.idx}
                              type="button"
                              onClick={() =>
                                setManualQuestions((prev) =>
                                  prev.map((item, i) => (i === qIdx ? { ...item, correctIndex: tf.idx } : item))
                                )
                              }
                              className={`p-2.5 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-1.5 ${
                                mq.correctIndex === tf.idx
                                  ? tf.idx === 0
                                    ? 'bg-emerald-100 border-emerald-500 text-emerald-900'
                                    : 'bg-red-100 border-red-500 text-red-900'
                                  : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {tf.idx === 0 ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <XCircle className="w-4 h-4 text-red-500" />
                              )}
                              {tf.label} {mq.correctIndex === tf.idx ? '(Gabarito)' : ''}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {mq.questionType === 'open' && (
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-emerald-800">
                          Gabarito de Referência / Palavras-chave esperadas *
                        </label>
                        <textarea
                          rows={2}
                          required
                          value={mq.options[0] || ''}
                          onChange={(e) => {
                            const val = e.target.value
                            setManualQuestions((prev) =>
                              prev.map((item, i) => (i === qIdx ? { ...item, options: [val] } : item))
                            )
                          }}
                          placeholder="Escreva a resposta esperada (os termos principais serão usados como referência na correção)..."
                          className="w-full px-3 py-2 text-xs border border-emerald-300 bg-emerald-50/30 rounded-lg"
                        />
                      </div>
                    )}

                    {mq.questionType === 'fill' && (
                      <div className="space-y-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-emerald-800 mb-1">
                            Palavra / Termo Correto que completa a lacuna *
                          </label>
                          <input
                            type="text"
                            required
                            value={mq.options[0] || ''}
                            onChange={(e) => {
                              const val = e.target.value
                              setManualQuestions((prev) =>
                                prev.map((item, i) =>
                                  i === qIdx
                                    ? { ...item, options: item.options.map((o, j) => (j === 0 ? val : o)) }
                                    : item
                                )
                              )
                            }}
                            placeholder="Ex.: sRGB"
                            className="w-full px-3 py-1.5 text-xs border border-emerald-400 bg-emerald-50/40 font-semibold rounded-lg"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <p className="text-[11px] text-slate-500">
                            Palavras distratoras opcionais (aparecem no Banco de Palavras junto com a correta):
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {[1, 2, 3].map((dIdx) => (
                              <input
                                key={dIdx}
                                type="text"
                                value={mq.options[dIdx] || ''}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setManualQuestions((prev) =>
                                    prev.map((item, i) =>
                                      i === qIdx
                                        ? {
                                            ...item,
                                            options: item.options.map((o, j) => (j === dIdx ? val : o)),
                                          }
                                        : item
                                    )
                                  )
                                }}
                                placeholder={`Distrator ${dIdx} (opcional)`}
                                className="px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg"
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {mq.questionType === 'drag' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] text-slate-500">
                            Informe as etapas na <strong>ordem correta</strong> (serão embaralhadas automaticamente para o colaborador):
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setManualQuestions((prev) =>
                                prev.map((item, i) =>
                                  i === qIdx ? { ...item, options: [...item.options, ''] } : item
                                )
                              )
                            }
                            className="text-[11px] font-semibold text-blue-600 hover:underline"
                          >
                            + Adicionar Etapa
                          </button>
                        </div>
                        {mq.options.map((step, sIdx) => (
                          <div key={sIdx} className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                              {sIdx + 1}º
                            </span>
                            <input
                              type="text"
                              required={sIdx < 2}
                              value={step}
                              onChange={(e) => {
                                const val = e.target.value
                                setManualQuestions((prev) =>
                                  prev.map((item, i) =>
                                    i === qIdx
                                      ? {
                                          ...item,
                                          options: item.options.map((o, j) => (j === sIdx ? val : o)),
                                        }
                                      : item
                                  )
                                )
                              }}
                              placeholder={`Etapa ${sIdx + 1} na sequência correta...`}
                              className="flex-1 px-3 py-1.5 text-xs border border-slate-300 bg-white rounded-lg"
                            />
                            {mq.options.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setManualQuestions((prev) =>
                                    prev.map((item, i) =>
                                      i === qIdx
                                        ? { ...item, options: item.options.filter((_, j) => j !== sIdx) }
                                        : item
                                    )
                                  )
                                }
                                className="text-slate-400 hover:text-red-600 px-1"
                                title="Remover etapa"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={() => setShowManualModal(false)}>
                  Cancelar
                </Button>
                <Button type="submit">Salvar e Publicar Atividade</Button>
              </div>
            </form>
          </Card>
        </div>
        )
      })()}

      {/* Modal: Interactive Multi-Question Quiz Player */}
      {activeQuizModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <Card className="w-full max-w-3xl p-6 max-h-[92vh] overflow-y-auto space-y-5">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <Badge variant="info">{activeQuizModal.category}</Badge>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800">
                    {activeQuizModal.modality}
                  </span>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                    Nível {activeQuizModal.levelLabel} • +{activeQuizModal.xpAmount} XP
                  </span>
                </div>
                <h3 className="text-xl font-bold text-slate-900">{activeQuizModal.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Base de referência: <strong>{activeQuizModal.sourceTitle}</strong> • {activeQuizModal.questions.length} questões
                  {activeQuizModal.createdAt ? ` • Criada em ${formatBrazilDateTime(activeQuizModal.createdAt)}` : ''}
                </p>
              </div>
              <button
                onClick={() => setActiveQuizModal(null)}
                className="text-slate-400 hover:text-slate-700 text-lg px-2"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Abas do Modal para o Admin: Questões vs Detalhes & Métricas */}
            {isAdmin && !quizResult && (
              <div className="flex gap-2 border-b border-slate-200 pb-3">
                <button
                  type="button"
                  onClick={() => setAdminQuizModalTab('questions')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    adminQuizModalTab === 'questions'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Questões & Gabarito ({activeQuizModal.questions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAdminQuizModalTab('details')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                    adminQuizModalTab === 'details'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" /> Detalhes & Métricas
                </button>
              </div>
            )}

            {/* Quiz Result Summary (after submission) */}
            {quizResult ? (
              <div className="space-y-4">
                <div
                  className={`p-5 rounded-2xl border text-center space-y-2 ${
                    quizResult.passed
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : 'bg-amber-50 border-amber-300 text-amber-950'
                  }`}
                >
                  <div className="flex justify-center">
                    {quizResult.passed ? (
                      <Trophy className="w-10 h-10 text-emerald-600" />
                    ) : (
                      <BookOpen className="w-10 h-10 text-amber-600" />
                    )}
                  </div>
                  <h4 className="text-xl font-extrabold">
                    Aproveitamento: {quizResult.scorePercentage}% ({quizResult.correctCount} de{' '}
                    {quizResult.totalQuestions} acertos)
                  </h4>
                  <p className="text-sm font-semibold">
                    Seus <strong>+{quizResult.xpEarned} NexPoints</strong> foram registrados e serão creditados após aprovação do Administrador!
                  </p>
                </div>

                <div className="space-y-3">
                  <h5 className="text-sm font-bold text-slate-900">Gabarito Detalhado das Questões:</h5>
                  {quizResult.questionResults.map((qr, idx) => (
                    <div
                      key={qr.questionId || idx}
                      className={`p-4 rounded-xl border text-xs space-y-1.5 ${
                        qr.isCorrect
                          ? 'bg-emerald-50/50 border-emerald-200'
                          : 'bg-red-50/50 border-red-200'
                      }`}
                    >
                      <p className="font-bold text-slate-900 text-sm">
                        {idx + 1}. {qr.questionText}
                      </p>
                      <p className={`inline-flex items-center gap-1.5 ${qr.isCorrect ? 'text-emerald-800 font-semibold' : 'text-red-700 font-semibold'}`}>
                        Sua resposta: {qr.userAnswer}{' '}
                        {qr.isCorrect ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-600" />
                        )}
                      </p>
                      {!qr.isCorrect && (
                        <p className="text-slate-700">
                          <strong>Resposta correta:</strong> {qr.correctAnswer}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex justify-between items-center pt-3 border-t border-slate-200">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setQuizResult(null)
                      setQuizAnswers({})
                    }}
                  >
                    <RefreshCw className="w-4 h-4 mr-1.5" /> Tentar Novamente
                  </Button>
                  <Button onClick={() => setActiveQuizModal(null)}>Concluir e Fechar</Button>
                </div>
              </div>
            ) : isAdmin && adminQuizModalTab === 'details' ? (
              /* Aba de Detalhes & Métricas (Admin) */
              <div className="space-y-5">
                {metricsLoading ? (
                  <div className="py-10 text-center text-slate-500 text-sm">
                    Carregando métricas da atividade...
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-lg font-extrabold text-slate-900">
                          {quizMetrics?.assignedUsersCount ?? activeQuizModal.assignedUsersCount}
                        </p>
                        <p className="text-[11px] text-slate-500">Vinculados</p>
                      </div>
                      <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                        <p className="text-lg font-extrabold text-blue-900">
                          {quizMetrics?.respondentsCount ?? activeQuizModal.respondentsCount ?? 0}
                        </p>
                        <p className="text-[11px] text-blue-700">Responderam</p>
                      </div>
                      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                        <p className="text-lg font-extrabold text-emerald-800">
                          {quizMetrics?.passedCount ?? activeQuizModal.passedCount ?? 0}
                        </p>
                        <p className="text-[11px] text-emerald-700">Aprovados (&ge;60%)</p>
                      </div>
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200">
                        <p className="text-lg font-extrabold text-red-700">
                          {quizMetrics?.failedCount ?? activeQuizModal.failedCount ?? 0}
                        </p>
                        <p className="text-[11px] text-red-600">Reprovados (&lt;60%)</p>
                      </div>
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                        <p className="text-lg font-extrabold text-amber-800">
                          {quizMetrics?.averageScore ?? activeQuizModal.averageScore ?? 0}%
                        </p>
                        <p className="text-[11px] text-amber-700">Média Geral</p>
                      </div>
                    </div>

                    {/* Lista de Tentativas / Respostas */}
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                        Histórico de Respostas ({quizMetrics?.attempts?.length ?? 0})
                      </h4>
                      {quizMetrics && quizMetrics.attempts.length > 0 ? (
                        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                          {quizMetrics.attempts.map((att) => (
                            <div
                              key={att.id}
                              className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <p className="font-bold text-slate-900">{att.userName}</p>
                                <p className="text-[11px] text-slate-500">
                                  {att.userEmail} • Respondido em {formatBrazilDateTime(att.createdAt)}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-bold text-slate-800">
                                  {att.scorePercentage}% ({att.correctCount}/{att.totalQuestions})
                                </span>
                                <Badge variant={att.passed ? 'success' : 'error'}>
                                  {att.passed ? 'Aprovado' : 'Reprovado'}
                                </Badge>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 p-4 rounded-xl bg-slate-50 border border-slate-200 text-center">
                          Nenhum colaborador respondeu esta atividade ainda.
                        </p>
                      )}
                    </div>

                    {/* Colaboradores Vinculados */}
                    {quizMetrics && quizMetrics.assignedUsers.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                          Colaboradores Vinculados ({quizMetrics.assignedUsers.length})
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                          {quizMetrics.assignedUsers.map((au) => (
                            <div
                              key={au.userId}
                              className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 truncate">{au.userName}</p>
                                <p className="text-[10px] text-slate-500 truncate">{au.userEmail}</p>
                              </div>
                              <Badge variant={au.completed ? (au.passed ? 'success' : 'error') : 'warning'}>
                                {au.completed ? `${au.score}%` : 'Pendente'}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                  <Button size="sm" variant="outline" onClick={() => setShowAssignUsersModal(true)}>
                    <Users className="w-3.5 h-3.5 mr-1.5" /> Vincular Usuários em Massa
                  </Button>
                  <Button variant="outline" onClick={() => setActiveQuizModal(null)}>
                    Fechar
                  </Button>
                </div>
              </div>
            ) : (
              /* Active Quiz Questions Form */
              <div className="space-y-5">
                <p className="text-xs text-slate-600">{activeQuizModal.description}</p>

                {activeQuizModal.questions.map((q, qIdx) => {
                  const modKind = getQuestionKind(q, activeQuizModal.modality)
                  return (
                    <div key={q.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-slate-900 text-sm">
                          <span className="text-blue-600 mr-1.5">Questão {qIdx + 1}:</span>
                          {modKind === 'fill' && !isAdmin ? 'Complete a lacuna abaixo:' : q.questionText}
                        </p>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 shrink-0">
                          {QUESTION_TYPE_LABELS[modKind]}
                        </span>
                      </div>

                      {modKind === 'open' ? (
                        /* 1. PERGUNTAS ABERTAS / DISSERTATIVA */
                        isAdmin ? (
                          <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 text-xs text-emerald-900">
                            <strong>Gabarito de referência (Admin):</strong>{' '}
                            {q.options[0]?.optionText || 'Questão dissertativa aberta.'}
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <textarea
                              rows={4}
                              value={quizAnswers[q.id]?.text || ''}
                              onChange={(e) =>
                                setQuizAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: { text: e.target.value },
                                }))
                              }
                              placeholder="Escreva sua resposta técnica detalhada utilizando os conceitos do tema..."
                              className="w-full p-3 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <p className="text-[11px] text-slate-500 flex items-center justify-between">
                              <span>Mínimo recomendado: 15 caracteres com termos técnicos do tema.</span>
                              <span>{(quizAnswers[q.id]?.text || '').trim().length} caracteres</span>
                            </p>
                          </div>
                        )
                      ) : modKind === 'drag' ? (
                        /* 2. ARRASTAR E SOLTAR (ORDENAÇÃO INTERATIVA) */
                        (() => {
                          const correctSteps = extractDragSteps(q)
                          const userSteps = dragOrders[q.id] || correctSteps
                          return isAdmin ? (
                            <div className="space-y-1.5">
                              <span className="text-[11px] font-bold text-emerald-700 uppercase">
                                Sequência Correta (Gabarito Admin):
                              </span>
                              <div className="space-y-1.5">
                                {correctSteps.map((step, sIdx) => (
                                  <div
                                    key={sIdx}
                                    className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-sm text-emerald-950 flex items-center gap-2.5"
                                  >
                                    <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                      {sIdx + 1}º
                                    </span>
                                    <span>{step}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <p className="text-xs text-slate-500">
                                Arraste os cartões (ou use as setas ↑/↓) para colocá-los na ordem correta de execução:
                              </p>
                              <div className="space-y-2">
                                {userSteps.map((step, sIdx) => {
                                  const isDragging =
                                    draggedItem?.questionId === q.id && draggedItem.index === sIdx
                                  return (
                                    <div
                                      key={`${q.id}-step-${sIdx}-${step}`}
                                      draggable
                                      onDragStart={() => setDraggedItem({ questionId: q.id, index: sIdx })}
                                      onDragOver={(e) => e.preventDefault()}
                                      onDrop={(e) => {
                                        e.preventDefault()
                                        if (draggedItem && draggedItem.questionId === q.id) {
                                          reorderDragSteps(q.id, draggedItem.index, sIdx)
                                        }
                                        setDraggedItem(null)
                                      }}
                                      onDragEnd={() => setDraggedItem(null)}
                                      className={`p-3 rounded-lg border bg-white text-sm flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing transition-all select-none ${
                                        isDragging
                                          ? 'border-blue-500 bg-blue-50 opacity-75 shadow-md'
                                          : 'border-slate-200 hover:border-blue-300 hover:bg-blue-50/30'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />
                                        <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                          {sIdx + 1}º
                                        </span>
                                        <span className="text-slate-800 font-medium">{step}</span>
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          disabled={sIdx === 0}
                                          onClick={() => reorderDragSteps(q.id, sIdx, sIdx - 1)}
                                          title="Mover para cima"
                                          className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                                        >
                                          <ArrowUp className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={sIdx === userSteps.length - 1}
                                          onClick={() => reorderDragSteps(q.id, sIdx, sIdx + 1)}
                                          title="Mover para baixo"
                                          className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                                        >
                                          <ArrowDown className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          )
                        })()
                      ) : modKind === 'fill' ? (
                        /* 3. PREENCHER LACUNAS COM PALAVRA */
                        (() => {
                          const correctOpt = q.options.find((o) => o.isCorrect)
                          const blankParts = q.questionText.split(/_{3,}/)
                          const currentVal = quizAnswers[q.id]?.text || ''
                          return isAdmin ? (
                            <div className="space-y-2">
                              <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-sm text-emerald-950">
                                <strong>Palavra correta (Gabarito Admin):</strong>{' '}
                                <span className="px-2 py-0.5 rounded bg-emerald-200 text-emerald-900 font-bold">
                                  {correctOpt?.optionText || '-'}
                                </span>
                              </div>
                              {q.options.length > 1 && (
                                <div className="flex flex-wrap gap-1.5 text-xs">
                                  <span className="text-slate-500 font-medium mr-1">Banco de palavras:</span>
                                  {q.options.map((opt) => (
                                    <span
                                      key={opt.id}
                                      className={`px-2 py-0.5 rounded-full border ${
                                        opt.isCorrect
                                          ? 'bg-emerald-100 border-emerald-300 text-emerald-800 font-bold'
                                          : 'bg-white border-slate-200 text-slate-600'
                                      }`}
                                    >
                                      {opt.optionText}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-3">
                              <div className="p-3.5 rounded-lg bg-white border border-slate-200 text-sm text-slate-800 leading-relaxed">
                                {blankParts.length > 1 ? (
                                  <>
                                    <span>{blankParts[0]}</span>
                                    <input
                                      type="text"
                                      value={currentVal}
                                      onChange={(e) =>
                                        setQuizAnswers((prev) => ({
                                          ...prev,
                                          [q.id]: { text: e.target.value },
                                        }))
                                      }
                                      placeholder="digite ou selecione..."
                                      className="mx-1.5 px-2.5 py-1 text-sm font-semibold text-blue-900 bg-blue-50 border-b-2 border-blue-500 rounded-t focus:outline-none focus:bg-blue-100 min-w-[170px]"
                                    />
                                    <span>{blankParts.slice(1).join('__________')}</span>
                                  </>
                                ) : (
                                  <div className="space-y-2">
                                    <p>{q.questionText}</p>
                                    <input
                                      type="text"
                                      value={currentVal}
                                      onChange={(e) =>
                                        setQuizAnswers((prev) => ({
                                          ...prev,
                                          [q.id]: { text: e.target.value },
                                        }))
                                      }
                                      placeholder="Digite a palavra ou termo que completa a lacuna..."
                                      className="w-full px-3 py-2 text-sm border border-blue-300 rounded-lg bg-blue-50/40 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                  </div>
                                )}
                              </div>

                              {q.options.length > 0 && (
                                <div className="space-y-1.5">
                                  <p className="text-[11px] font-semibold text-slate-500 uppercase">
                                    Banco de palavras (clique para preencher ou digite acima):
                                  </p>
                                  <div className="flex flex-wrap gap-2">
                                    {q.options.map((opt) => {
                                      const isSelected =
                                        currentVal.trim().toLowerCase() === opt.optionText.trim().toLowerCase()
                                      return (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          onClick={() =>
                                            setQuizAnswers((prev) => ({
                                              ...prev,
                                              [q.id]: { text: opt.optionText },
                                            }))
                                          }
                                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                                            isSelected
                                              ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                              : 'bg-white text-slate-700 border-slate-300 hover:border-blue-400 hover:bg-blue-50'
                                          }`}
                                        >
                                          {opt.optionText}
                                        </button>
                                      )
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          )
                        })()
                      ) : modKind === 'tf' ? (
                        /* 4. VERDADEIRO OU FALSO */
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {q.options.map((opt) => {
                            const isTrueOption = opt.optionText.trim().toLowerCase().startsWith('verdadeiro')
                            const selected = !isAdmin && quizAnswers[q.id]?.optionId === opt.id
                            return isAdmin ? (
                              <div
                                key={opt.id}
                                className={`p-3.5 rounded-xl text-sm border flex items-center justify-between ${
                                  opt.isCorrect
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-bold'
                                    : 'bg-white border-slate-200 text-slate-600'
                                }`}
                              >
                                <span className="inline-flex items-center gap-2">
                                  {isTrueOption ? (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                  ) : (
                                    <XCircle className="w-4 h-4 text-red-500" />
                                  )}
                                  {opt.optionText}
                                </span>
                                {opt.isCorrect && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                    Gabarito Admin
                                  </span>
                                )}
                              </div>
                            ) : (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setQuizAnswers((prev) => ({
                                    ...prev,
                                    [q.id]: { optionId: opt.id },
                                  }))
                                }
                                className={`p-3.5 rounded-xl text-sm font-semibold border transition-all flex items-center justify-center gap-2 ${
                                  selected
                                    ? isTrueOption
                                      ? 'bg-emerald-100 border-emerald-500 text-emerald-950 shadow-xs'
                                      : 'bg-red-100 border-red-500 text-red-950 shadow-xs'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                {isTrueOption ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                ) : (
                                  <XCircle className="w-4 h-4 text-red-500" />
                                )}
                                {opt.optionText}
                              </button>
                            )
                          })}
                        </div>
                      ) : (
                        /* 5. MÚLTIPLA ESCOLHA (QUIZ) */
                        <div className="space-y-2">
                          {q.options.map((opt, oIdx) => {
                            const selected = !isAdmin && quizAnswers[q.id]?.optionId === opt.id
                            return isAdmin ? (
                              <div
                                key={opt.id}
                                className={`w-full text-left p-3 rounded-lg text-sm border flex items-center justify-between ${
                                  opt.isCorrect
                                    ? 'bg-emerald-50/60 border-emerald-300 text-emerald-950 font-medium'
                                    : 'bg-white border-slate-200 text-slate-700'
                                }`}
                              >
                                <span>
                                  <strong className="mr-2">{String.fromCharCode(65 + oIdx)})</strong>
                                  {opt.optionText}
                                </span>
                                {opt.isCorrect && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0 ml-2 inline-flex items-center gap-1">
                                    <CheckCircle2 className="w-3 h-3" /> Gabarito Admin
                                  </span>
                                )}
                              </div>
                            ) : (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setQuizAnswers((prev) => ({
                                    ...prev,
                                    [q.id]: { optionId: opt.id },
                                  }))
                                }
                                className={`w-full text-left p-3 rounded-lg text-sm border transition-all flex items-center justify-between ${
                                  selected
                                    ? 'bg-blue-100 border-blue-500 text-blue-950 font-semibold shadow-2xs'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <span>
                                  <strong className="mr-2">{String.fromCharCode(65 + oIdx)})</strong>
                                  {opt.optionText}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                  <div className="flex items-center gap-2">
                    {isAdmin && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setShowAssignUsersModal(true)}
                        >
                          <Users className="w-3.5 h-3.5 mr-1.5" /> Vincular Usuários em Massa
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-red-600 border-red-200 hover:bg-red-50"
                          onClick={async () => {
                            const ok = await showConfirm({
                              title: 'Excluir Quiz?',
                              message: `Deseja excluir o quiz "${activeQuizModal.title}" permanentemente?`,
                              confirmText: 'Sim, Excluir',
                              cancelText: 'Cancelar',
                              variant: 'danger',
                            })
                            if (!ok) return
                            try {
                              await quizzesApi.delete(activeQuizModal.id, token || undefined)
                              await loadQuizzes()
                              setActiveQuizModal(null)
                              showToast('Quiz excluído!', { type: 'info', subtitle: activeQuizModal.title })
                            } catch {
                              setActiveQuizModal(null)
                            }
                          }}
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Excluir Quiz
                        </Button>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={() => setActiveQuizModal(null)}>
                      {isAdmin ? 'Fechar' : 'Cancelar'}
                    </Button>
                    {!isAdmin && (
                      <Button
                        disabled={isSubmittingQuiz}
                        onClick={handleSubmitActiveQuiz}
                      >
                        {isSubmittingQuiz ? (
                          'Avaliando Respostas...'
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4 mr-1.5" /> Finalizar e Enviar Respostas
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Modal: Vincular Usuários em Massa (Admin) */}
      {showAssignUsersModal && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900">Vincular Usuários em Massa</h3>
              <button onClick={() => setShowAssignUsersModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Selecione os colaboradores que receberão esta atividade obrigatória:
            </p>
            <div className="max-h-60 overflow-y-auto space-y-2">
              {allUsersList.map((u) => {
                const checked = selectedUserIds.includes(u.id)
                return (
                  <label
                    key={u.id}
                    className="flex items-center gap-3 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedUserIds((prev) =>
                          checked ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                        )
                      }
                    />
                    <div>
                      <p className="font-bold text-slate-900">{u.fullName}</p>
                      <p className="text-slate-500">{u.email}</p>
                    </div>
                  </label>
                )
              })}
            </div>
            {assignToast && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 font-semibold">
                {assignToast}
              </div>
            )}
            <div className="flex justify-between items-center pt-2">
              <button
                type="button"
                onClick={() => setSelectedUserIds(allUsersList.map((u) => u.id))}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Selecionar Todos
              </button>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setShowAssignUsersModal(false)}>
                  Fechar
                </Button>
                <Button
                  size="sm"
                  onClick={async () => {
                    const targetIds = selectedUserIds.length > 0 ? selectedUserIds : allUsersList.map((u) => u.id)
                    if (activeQuizModal) {
                      try {
                        await quizzesApi.assignUsers(activeQuizModal.id, targetIds, token || undefined)
                        await loadQuizzes()
                      } catch {
                        // fallback
                      }
                    }
                    setAssignToast(`${targetIds.length} colaborador(es) vinculados com sucesso!`)
                    showToast('Usuários vinculados em massa!', {
                      type: 'success',
                      subtitle: `${targetIds.length} colaborador(es) vinculados à atividade.`,
                    })
                    setTimeout(() => {
                      setAssignToast(null)
                      setShowAssignUsersModal(false)
                    }, 1500)
                  }}
                >
                  Confirmar Vínculo
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Modal: Todos os Usuários do Ranking com Busca e Paginação */}
      {showAllRankingModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-xl p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900">Ranking Completo de Usuários</h3>
              <button onClick={() => setShowAllRankingModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              value={rankingSearch}
              onChange={(e) => {
                setRankingSearch(e.target.value)
                setRankingPage(1)
              }}
              placeholder="Pesquisar colaborador no ranking..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <div className="flex-1 overflow-y-auto space-y-2">
              {(leaderboard || [])
                .filter((e) => !rankingSearch.trim() || e.userName.toLowerCase().includes(rankingSearch.toLowerCase()))
                .slice((rankingPage - 1) * 10, rankingPage * 10)
                .map((entry) => (
                  <div
                    key={entry.userId}
                    className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-sm text-blue-600">#{entry.position}</span>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{entry.userName}</p>
                      </div>
                    </div>
                    <span className="text-sm font-extrabold text-slate-900">{entry.totalXp} XP</span>
                  </div>
                ))}
            </div>
          </Card>
        </div>
      )}

      {/* Modal: Todos os Emblemas e Como Ganhar */}
      {showAllBadgesModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-2xl p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Todos os Emblemas Disponíveis</h3>
                <p className="text-xs text-slate-500">Confira a descrição de como desbloquear cada conquista</p>
              </div>
              <button onClick={() => setShowAllBadgesModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
              {allBadgesCatalog.map((b) => (
                <div key={b.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Trophy className="w-4 h-4 text-amber-500" /> {b.name}
                    </h4>
                    <Badge variant="info">{b.requiredPoints} XP</Badge>
                  </div>
                  <p className="text-xs text-slate-600">{b.description}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
