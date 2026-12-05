import { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  MessageSquare,
  Plus,
  Search,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Flame,
  Eye,
  ChevronUp,
  ThumbsUp,
  Star,
  Trash2,
  X,
  Tag,
} from 'lucide-react'
import Card from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import DescriptionField from '../components/ui/DescriptionField'
import DescriptionRenderer from '../components/ui/DescriptionRenderer'
import TopicMediaPreview from '../components/ui/TopicMediaPreview'
import { useAuth } from '../contexts/AuthContext'
import { forumApi, categoriesApi, ForumQuestionDto as ForumQuestion } from '../services/api'
import { showToast, showConfirm } from '../utils/toast'

const DEFAULT_FORUM_CATEGORIES = [
  'Integrações',
  'Tecnologia & DevOps',
  'Recursos Humanos',
  'Marketing',
  'Infraestrutura',
  'Editorial',
  'Segurança',
]

export default function Forum() {
  const { user, token } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const isAdmin = user?.role === 'Admin'

  const [forumQuestions, setForumQuestions] = useState<ForumQuestion[]>([])
  const [votedQuestionIds, setVotedQuestionIds] = useState<Set<string | number>>(new Set())
  const [categories, setCategories] = useState<string[]>(DEFAULT_FORUM_CATEGORIES)
  const [isLoading, setIsLoading] = useState(true)

  // Modals
  const [selectedQuestion, setSelectedQuestion] = useState<ForumQuestion | null>(null)
  const [showNewQuestionModal, setShowNewQuestionModal] = useState(false)
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false)

  // Filters
  const [forumCriterion, setForumCriterion] = useState<
    'Todos' | 'Erros Conhecidos' | 'Resolvidos' | 'Abertos' | 'Mais Votados'
  >('Todos')
  const [forumTagFilter, setForumTagFilter] = useState('Todas')
  const [forumSearch, setForumSearch] = useState('')

  // New Question Form
  const [newQTitle, setNewQTitle] = useState('')
  const [newQDescription, setNewQDescription] = useState('')
  const [newQTag, setNewQTag] = useState(DEFAULT_FORUM_CATEGORIES[0])
  const [newQIsError, setNewQIsError] = useState(false)
  const [isSubmittingQuestion, setIsSubmittingQuestion] = useState(false)

  // New Comment Form
  const [commentText, setCommentText] = useState('')
  const [markAsSolution, setMarkAsSolution] = useState(false)
  const [isSubmittingComment, setIsSubmittingComment] = useState(false)

  // New Category Form
  const [newCategoryName, setNewCategoryName] = useState('')
  const [isSubmittingCategory, setIsSubmittingCategory] = useState(false)

  // Action locks to prevent double-clicks
  const [busyActionId, setBusyActionId] = useState<string | null>(null)
  const submittingQuestionRef = useRef(false)
  const submittingCommentRef = useRef(false)

  const fetchForumData = useCallback(async () => {
    setIsLoading(true)
    try {
      const [questionsRes, catsRes] = await Promise.all([
        forumApi.getQuestions(token || undefined),
        categoriesApi.getAll(token || undefined).catch(() => []),
      ])

      if (questionsRes) {
        setForumQuestions(questionsRes)
        const votedIds = new Set<string | number>()
        questionsRes.forEach((q) => {
          if (q.userVoted) votedIds.add(q.id)
        })
        setVotedQuestionIds(votedIds)
      }

      const apiCatNames = (catsRes || []).map((c) => c.name).filter(Boolean)
      const questionTags = (questionsRes || []).map((q) => q.tag).filter(Boolean)
      const merged = Array.from(new Set([...DEFAULT_FORUM_CATEGORIES, ...apiCatNames, ...questionTags]))
      setCategories(merged)
      if (merged.length > 0 && !merged.includes(newQTag)) {
        setNewQTag(merged[0])
      }
    } catch (err) {
      console.error('Erro ao carregar dados do fórum:', err)
    } finally {
      setIsLoading(false)
    }
  }, [token])

  useEffect(() => {
    fetchForumData()
  }, [fetchForumData])

  // Open question from query param (?questionId=...)
  useEffect(() => {
    const qId = searchParams.get('questionId')
    if (qId && forumQuestions.length > 0 && !selectedQuestion) {
      const match = forumQuestions.find((q) => String(q.id) === String(qId))
      if (match) {
        handleOpenQuestion(match)
        setSearchParams({}, { replace: true })
      }
    }
  }, [searchParams, forumQuestions])

  const handleVoteQuestion = async (e: React.MouseEvent, questionId: number | string) => {
    e.stopPropagation()
    const lockKey = `vote-q-${questionId}`
    if (busyActionId === lockKey) return
    setBusyActionId(lockKey)
    try {
      const res = await forumApi.toggleVote(questionId, token || undefined)
      const updatedQuestion = res.question

      setVotedQuestionIds((prev) => {
        const next = new Set(prev)
        if (res.userVoted) {
          next.add(questionId)
        } else {
          next.delete(questionId)
        }
        return next
      })

      setForumQuestions((prev) =>
        prev.map((q) => (String(q.id) === String(questionId) ? updatedQuestion : q))
      )

      if (selectedQuestion && String(selectedQuestion.id) === String(questionId)) {
        setSelectedQuestion(updatedQuestion)
      }
    } catch (err) {
      console.error('Erro ao registrar voto:', err)
    } finally {
      setBusyActionId(null)
    }
  }

  const handleOpenQuestion = async (question: ForumQuestion) => {
    setSelectedQuestion({ ...question, views: question.views + 1 })
    try {
      const updatedQuestion = await forumApi.incrementView(question.id, token || undefined)
      setForumQuestions((prev) =>
        prev.map((q) => (String(q.id) === String(question.id) ? updatedQuestion : q))
      )
      setSelectedQuestion(updatedQuestion)
    } catch (err) {
      console.error('Erro ao registrar visualização:', err)
    }
  }

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingQuestionRef.current || isSubmittingQuestion || !newQTitle.trim() || !newQDescription.trim()) return

    submittingQuestionRef.current = true
    setIsSubmittingQuestion(true)
    try {
      const authorHandle = user?.fullName
        ? `@${user.fullName.toLowerCase().replace(/\s+/g, '_')}`
        : '@usuario'

      const createdQuestion = await forumApi.createQuestion(
        {
          title: newQTitle.trim(),
          description: newQDescription.trim(),
          tag: newQTag,
          author: authorHandle,
          isKnownError: newQIsError,
        },
        token || undefined
      )

      setForumQuestions((prev) => [createdQuestion, ...prev])
      if (createdQuestion.userVoted) {
        setVotedQuestionIds((prev) => new Set(prev).add(createdQuestion.id))
      }

      setShowNewQuestionModal(false)
      setNewQTitle('')
      setNewQDescription('')
      setNewQIsError(false)
      showToast('Tópico publicado no Fórum!', { type: 'success', subtitle: createdQuestion.title })
    } catch (err) {
      console.error('Erro ao criar pergunta no fórum:', err)
      showToast('Erro ao publicar tópico no Fórum.', { type: 'error' })
    } finally {
      submittingQuestionRef.current = false
      setIsSubmittingQuestion(false)
    }
  }

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingCommentRef.current || isSubmittingComment || !selectedQuestion || !commentText.trim()) return

    submittingCommentRef.current = true
    setIsSubmittingComment(true)
    try {
      const updatedQuestion = await forumApi.addComment(
        selectedQuestion.id,
        {
          content: commentText.trim(),
          author: user?.fullName || 'Colaborador',
          isSolution: markAsSolution,
        },
        token || undefined
      )

      setSelectedQuestion(updatedQuestion)
      setForumQuestions((prev) =>
        prev.map((q) => (String(q.id) === String(selectedQuestion.id) ? updatedQuestion : q))
      )

      setCommentText('')
      setMarkAsSolution(false)
      showToast('Resposta publicada com sucesso!', { type: 'success' })
    } catch (err) {
      console.error('Erro ao adicionar comentário:', err)
      showToast('Erro ao publicar resposta.', { type: 'error' })
    } finally {
      submittingCommentRef.current = false
      setIsSubmittingComment(false)
    }
  }

  const handleToggleCommentSolution = async (commentId: string | number) => {
    if (!selectedQuestion) return
    const lockKey = `sol-${commentId}`
    if (busyActionId === lockKey) return
    setBusyActionId(lockKey)
    try {
      const updatedQuestion = await forumApi.toggleCommentSolution(
        selectedQuestion.id,
        commentId,
        token || undefined
      )
      setSelectedQuestion(updatedQuestion)
      setForumQuestions((prev) =>
        prev.map((q) => (String(q.id) === String(selectedQuestion.id) ? updatedQuestion : q))
      )
    } catch (err) {
      console.error('Erro ao atualizar solução:', err)
    } finally {
      setBusyActionId(null)
    }
  }

  const handleVoteComment = async (commentId: string | number) => {
    if (!selectedQuestion) return
    const lockKey = `vote-c-${commentId}`
    if (busyActionId === lockKey) return
    setBusyActionId(lockKey)
    try {
      const updatedQuestion = await forumApi.voteComment(
        selectedQuestion.id,
        commentId,
        token || undefined
      )
      setSelectedQuestion(updatedQuestion)
      setForumQuestions((prev) =>
        prev.map((q) => (String(q.id) === String(selectedQuestion.id) ? updatedQuestion : q))
      )
    } catch (err) {
      console.error('Erro ao votar no comentário:', err)
    } finally {
      setBusyActionId(null)
    }
  }

  const handleDeleteComment = async (commentId: string | number) => {
    if (!selectedQuestion) return
    const ok = await showConfirm({
      title: 'Excluir Resposta?',
      message: 'Deseja excluir esta resposta do fórum permanentemente?',
      confirmText: 'Sim, Excluir',
      cancelText: 'Cancelar',
      variant: 'danger',
    })
    if (!ok) return
    try {
      const updatedQuestion = await forumApi.deleteComment(
        selectedQuestion.id,
        commentId,
        token || undefined
      )
      setSelectedQuestion(updatedQuestion)
      setForumQuestions((prev) =>
        prev.map((q) => (String(q.id) === String(selectedQuestion.id) ? updatedQuestion : q))
      )
      showToast('Resposta excluída', { type: 'info' })
    } catch (err) {
      console.error('Erro ao excluir comentário:', err)
    }
  }

  const handleDeleteQuestion = async (questionId: string | number) => {
    const ok = await showConfirm({
      title: 'Excluir Tópico do Fórum?',
      message: 'Tem certeza que deseja excluir este tópico e todas as suas respostas?',
      confirmText: 'Sim, Excluir',
      cancelText: 'Cancelar',
      variant: 'danger',
    })
    if (!ok) return
    try {
      await forumApi.deleteQuestion(questionId, token || undefined)
    } catch {
      // fallback
    }
    setForumQuestions((prev) => prev.filter((q) => String(q.id) !== String(questionId)))
    if (selectedQuestion && String(selectedQuestion.id) === String(questionId)) {
      setSelectedQuestion(null)
    }
    showToast('Tópico excluído do fórum', { type: 'info' })
  }

  const handleToggleKnownErrorFlag = async (question: ForumQuestion) => {
    const lockKey = `err-flag-${question.id}`
    if (busyActionId === lockKey) return
    setBusyActionId(lockKey)
    try {
      const updatedQuestion = await forumApi.toggleKnownError(question.id, token || undefined)
      setForumQuestions((prev) =>
        prev.map((q) => (String(q.id) === String(question.id) ? updatedQuestion : q))
      )
      if (selectedQuestion && String(selectedQuestion.id) === String(question.id)) {
        setSelectedQuestion(updatedQuestion)
      }
      showToast(
        updatedQuestion.isKnownError
          ? 'Tópico classificado como Erro Conhecido!'
          : 'Classificação de Erro Conhecido removida.',
        { type: 'info' }
      )
    } catch (err) {
      console.error('Erro ao classificar erro conhecido:', err)
    } finally {
      setBusyActionId(null)
    }
  }

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newCategoryName.trim()
    if (isSubmittingCategory || !trimmed) return
    setIsSubmittingCategory(true)
    try {
      await categoriesApi.create({ name: trimmed }, token || undefined)
    } catch {
      // fallback local if duplicate
    } finally {
      setCategories((prev) => Array.from(new Set([...prev, trimmed])))
      setNewQTag(trimmed)
      setNewCategoryName('')
      setShowAddCategoryModal(false)
      setIsSubmittingCategory(false)
      showToast('Categoria adicionada com sucesso!', { type: 'success', subtitle: trimmed })
    }
  }

  const filteredForumQuestions = forumQuestions
    .filter((q) => {
      if (forumCriterion === 'Erros Conhecidos' && !q.isKnownError) return false
      if (forumCriterion === 'Resolvidos' && !q.hasBestAnswer) return false
      if (forumCriterion === 'Abertos' && q.hasBestAnswer) return false
      if (forumTagFilter !== 'Todas' && q.tag !== forumTagFilter) return false
      if (forumSearch) {
        const query = forumSearch.toLowerCase()
        const matchTitle = q.title.toLowerCase().includes(query)
        const matchDesc = q.description.toLowerCase().includes(query)
        const matchAuthor = q.author.toLowerCase().includes(query)
        const matchTag = q.tag.toLowerCase().includes(query)
        if (!matchTitle && !matchDesc && !matchAuthor && !matchTag) return false
      }
      return true
    })
    .sort((a, b) => {
      if (forumCriterion === 'Mais Votados') return b.votes - a.votes
      return 0
    })

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500 uppercase tracking-wide mb-1">Colaboração Técnica</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 flex items-center gap-2.5">
            <MessageSquare className="w-7 h-7 sm:w-8 sm:h-8 text-blue-600 shrink-0" />
            <span>Fórum de Dúvidas & Incidentes</span>
          </h1>
          <p className="text-slate-600 mt-1">
            Tire dúvidas, compartilhe soluções validadas e colabore com toda a equipe em tempo real.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isAdmin && (
            <Button variant="outline" onClick={() => setShowAddCategoryModal(true)}>
              <Tag className="w-4 h-4 mr-2" />
              Adicionar Categoria
            </Button>
          )}
          <Button onClick={() => setShowNewQuestionModal(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Fazer uma Pergunta
          </Button>
        </div>
      </div>

      {/* Main Forum Card */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">Tópicos da Comunidade</h2>
            <span className="px-2.5 py-0.5 bg-blue-100 text-blue-700 text-xs font-bold rounded-full">
              {filteredForumQuestions.length}
            </span>
          </div>
        </div>

        {/* Filters */}
        <div className="space-y-3 mb-5 border-y border-slate-100 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'Todos', label: 'Todos os Tópicos', icon: null },
              { id: 'Erros Conhecidos', label: 'Erros Conhecidos', icon: AlertTriangle },
              { id: 'Resolvidos', label: 'Resolvidos (Com Solução)', icon: CheckCircle2 },
              { id: 'Abertos', label: 'Em Aberto', icon: HelpCircle },
              { id: 'Mais Votados', label: 'Mais Votados', icon: Flame },
            ].map((crit) => {
              const CritIcon = crit.icon
              return (
                <button
                  key={crit.id}
                  onClick={() => setForumCriterion(crit.id as typeof forumCriterion)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                    forumCriterion === crit.id
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {CritIcon && <CritIcon className="w-3.5 h-3.5" />}
                  {crit.label}
                </button>
              )
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Filtrar perguntas, soluções ou palavras-chave..."
                value={forumSearch}
                onChange={(e) => setForumSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-500 whitespace-nowrap">Categoria:</span>
              <select
                value={forumTagFilter}
                onChange={(e) => setForumTagFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
              >
                <option value="Todas">Todas</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {(forumCriterion !== 'Todos' || forumTagFilter !== 'Todas' || forumSearch) && (
                <button
                  onClick={() => {
                    setForumCriterion('Todos')
                    setForumTagFilter('Todas')
                    setForumSearch('')
                  }}
                  className="text-xs text-blue-600 hover:underline px-2 py-1 whitespace-nowrap"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Questions List */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="space-y-4">
            {filteredForumQuestions.map((question) => {
              const userVoted = votedQuestionIds.has(question.id)
              return (
                <div
                  key={question.id}
                  onClick={() => handleOpenQuestion(question)}
                  className="flex flex-col sm:flex-row gap-3 sm:gap-4 p-3.5 sm:p-4 bg-slate-50 rounded-xl hover:bg-slate-100/90 border border-transparent hover:border-blue-200 transition-all cursor-pointer group"
                >
                  {/* Votes column */}
                  <div className="flex sm:flex-col items-center sm:justify-center gap-2 sm:gap-0 sm:min-w-[50px] p-1">
                    <button
                      title={userVoted ? 'Remover voto' : 'Votar nesta dúvida'}
                      disabled={busyActionId === `vote-q-${question.id}`}
                      onClick={(e) => handleVoteQuestion(e, question.id)}
                      className={`p-2 rounded-lg transition-all disabled:opacity-50 ${
                        userVoted
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-400 hover:bg-slate-200 hover:text-blue-600'
                      }`}
                    >
                      <ChevronUp className="w-5 h-5" />
                    </button>
                    <span
                      className={`text-sm font-bold sm:mt-1 ${
                        userVoted ? 'text-blue-600 font-extrabold' : 'text-slate-900'
                      }`}
                    >
                      {question.votes}
                    </span>
                    <span className="text-[10px] text-slate-500 font-medium">votos</span>
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <Badge variant="info">{question.tag}</Badge>
                      {question.isKnownError && (
                        <span className="px-2 py-0.5 bg-red-100 text-red-700 text-xs font-semibold rounded-full inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" /> Erro Conhecido
                        </span>
                      )}
                      <span className="text-xs text-slate-500">
                        Perguntado por <strong className="text-slate-700">{question.author}</strong> • {question.time}
                      </span>
                    </div>

                    <h4 className="font-semibold text-slate-900 mb-1 group-hover:text-blue-600 transition-colors">
                      {question.title}
                    </h4>
                    <TopicMediaPreview content={question.description} clampLines={2} className="mb-3" />

                    <div className="flex items-center gap-5 text-xs text-slate-500">
                      <span className="flex items-center gap-1.5 font-medium">
                        <MessageSquare className="w-4 h-4 text-slate-400" />
                        {question.answers} {question.answers === 1 ? 'Resposta' : 'Respostas'}
                      </span>
                      <span className="flex items-center gap-1.5 font-medium">
                        <Eye className="w-4 h-4 text-slate-400" />
                        {question.views} Visualizações
                      </span>
                      {question.hasBestAnswer && (
                        <span className="flex items-center gap-1 text-green-700 font-semibold bg-green-50 px-2 py-0.5 rounded">
                          <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
                          Solução Aprovada
                        </span>
                      )}
                    </div>

                    {question.hasBestAnswer && question.comments.find((c) => c.isSolution) && (
                      <div className="mt-3 p-3 bg-green-50/80 border border-green-200 rounded-lg">
                        <p className="text-xs text-green-800 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4 text-green-600" />
                          Resposta Selecionada / Solução:
                        </p>
                        <p className="text-xs text-green-700 mt-1 line-clamp-2">
                          {question.comments.find((c) => c.isSolution)?.content}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}

            {filteredForumQuestions.length === 0 && (
              <div className="p-8 text-center bg-slate-50 rounded-xl text-slate-500">
                <p className="font-semibold text-slate-700">Nenhum tópico encontrado com esses critérios.</p>
                <p className="text-xs mt-1">Tente ajustar a busca ou selecione outra categoria.</p>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* MODAL 1: Question Detail & Comments */}
      {selectedQuestion && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col">
            <div className="p-6 border-b border-slate-100 flex items-start justify-between">
              <div className="flex-1 pr-4">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <Badge variant="info">{selectedQuestion.tag}</Badge>
                  {selectedQuestion.isKnownError && (
                    <span className="px-2 py-0.5 bg-red-100 text-red-700 text-xs font-bold rounded-full inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> Erro Conhecido Documentado
                    </span>
                  )}
                  <span className="text-xs text-slate-500">
                    Publicado por <strong>{selectedQuestion.author}</strong> {selectedQuestion.time}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-slate-900 leading-snug">{selectedQuestion.title}</h2>
              </div>
              <button
                onClick={() => setSelectedQuestion(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="p-4 bg-slate-50 rounded-xl text-sm text-slate-800 leading-relaxed border border-slate-100">
                <DescriptionRenderer content={selectedQuestion.description} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 border border-slate-200 rounded-xl">
                <div className="flex items-center gap-4 text-xs text-slate-600">
                  <button
                    disabled={busyActionId === `vote-q-${selectedQuestion.id}`}
                    onClick={(e) => handleVoteQuestion(e, selectedQuestion.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all disabled:opacity-50 ${
                      votedQuestionIds.has(selectedQuestion.id)
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    <ChevronUp className="w-4 h-4" />
                    {selectedQuestion.votes} Votos
                  </button>
                  <span className="flex items-center gap-1 font-medium">
                    <Eye className="w-4 h-4 text-slate-400" />
                    {selectedQuestion.views} visualizações
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    disabled={busyActionId === `err-flag-${selectedQuestion.id}`}
                    onClick={() => handleToggleKnownErrorFlag(selectedQuestion)}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-all flex items-center gap-1.5 disabled:opacity-50 ${
                      selectedQuestion.isKnownError
                        ? 'bg-red-50 border-red-300 text-red-700 hover:bg-red-100'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 text-red-500" />
                    {selectedQuestion.isKnownError
                      ? 'Classificado como Erro Conhecido'
                      : 'Classificar como Erro Conhecido'}
                  </button>
                  <button
                    onClick={() => handleDeleteQuestion(selectedQuestion.id)}
                    title="Excluir Tópico"
                    className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition-colors inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Excluir
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h4 className="font-bold text-slate-900 text-base flex items-center gap-2">
                    Respostas & Soluções ({selectedQuestion.comments.length})
                  </h4>
                  {selectedQuestion.hasBestAnswer && (
                    <span className="text-xs text-green-700 font-semibold bg-green-100 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Solução Validada
                    </span>
                  )}
                </div>

                {selectedQuestion.comments.map((comment) => (
                  <div
                    key={comment.id}
                    className={`p-4 rounded-xl border transition-all ${
                      comment.isSolution
                        ? 'bg-green-50/80 border-green-300 shadow-sm'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">
                          {comment.author.charAt(0).toUpperCase()}
                        </div>
                        <span className="text-sm font-semibold text-slate-900">{comment.author}</span>
                        <span className="text-xs text-slate-400">• {comment.time}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          disabled={busyActionId === `vote-c-${comment.id}`}
                          onClick={() => handleVoteComment(comment.id)}
                          className="text-xs px-2 py-1 rounded bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-600 font-semibold transition-colors inline-flex items-center gap-1 disabled:opacity-50"
                          title="Curtir resposta"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" /> {comment.votes || 0}
                        </button>
                        {comment.isSolution && (
                          <span className="px-2 py-0.5 bg-green-200 text-green-800 text-[11px] font-bold rounded-full inline-flex items-center gap-1">
                            <Star className="w-3 h-3 fill-green-800" /> Solução Selecionada
                          </span>
                        )}
                        <button
                          disabled={busyActionId === `sol-${comment.id}`}
                          onClick={() => handleToggleCommentSolution(comment.id)}
                          className={`text-xs px-2 py-1 rounded transition-colors disabled:opacity-50 ${
                            comment.isSolution
                              ? 'text-red-600 hover:bg-red-50'
                              : 'text-green-700 hover:bg-green-100 font-medium'
                          }`}
                        >
                          {comment.isSolution ? 'Desmarcar Solução' : 'Marcar como Solução'}
                        </button>
                        <button
                          onClick={() => handleDeleteComment(comment.id)}
                          title="Excluir resposta"
                          className="text-xs text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="sm:pl-9">
                      <DescriptionRenderer content={comment.content} />
                    </div>
                  </div>
                ))}

                {selectedQuestion.comments.length === 0 && (
                  <p className="text-xs text-slate-500 text-center py-4">
                    Ainda não há respostas para esta pergunta. Seja o primeiro a ajudar!
                  </p>
                )}
              </div>

              <form onSubmit={handleAddComment} className="border-t border-slate-100 pt-4 space-y-3">
                <DescriptionField
                  label="Adicionar Resposta Técnica"
                  placeholder="Escreva orientações detalhadas, comandos, resoluções testadas... Cole prints (Ctrl+V) ou insira imagens."
                  value={commentText}
                  onChange={setCommentText}
                  rows={3}
                  required
                />
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={markAsSolution}
                      onChange={(e) => setMarkAsSolution(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                    />
                    <span>Marcar esta resposta como a Solução Recomendada</span>
                  </label>
                  <Button type="submit" size="sm" disabled={isSubmittingComment}>
                    {isSubmittingComment ? 'Publicando...' : 'Publicar Resposta'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Create New Forum Question */}
      {showNewQuestionModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xl font-bold text-slate-900">Fazer uma Pergunta no Fórum</h3>
              <button
                onClick={() => setShowNewQuestionModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateQuestion} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Título da Dúvida ou Incidente *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Como configurar webhook de pagamentos em produção?"
                  value={newQTitle}
                  onChange={(e) => setNewQTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-slate-700">Categoria / Tag *</label>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setShowAddCategoryModal(true)}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      + Nova Categoria
                    </button>
                  )}
                </div>
                <select
                  value={newQTag}
                  onChange={(e) => setNewQTag(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <DescriptionField
                label="Descrição e Detalhes"
                required
                rows={4}
                placeholder="Explique o contexto, passos para reproduzir, mensagens de erro e o que já foi tentado... Você pode colar prints de tela (Ctrl+V) ou inserir imagens."
                value={newQDescription}
                onChange={setNewQDescription}
              />

              <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newQIsError}
                    onChange={(e) => setNewQIsError(e.target.checked)}
                    className="mt-0.5 rounded text-red-600 focus:ring-red-500 w-4 h-4"
                  />
                  <div>
                    <span className="text-xs font-bold text-red-900 block">
                      Classificar como Erro Conhecido / Incidente
                    </span>
                    <span className="text-[11px] text-red-700 block">
                      Este tópico será automaticamente listado na central de Erros Conhecidos para que outros colaboradores encontrem a solução rapidamente.
                    </span>
                  </div>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowNewQuestionModal(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isSubmittingQuestion}>
                  {isSubmittingQuestion ? 'Publicando...' : 'Publicar Tópico'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Add Category for Forum (Admin) */}
      {showAddCategoryModal && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900">Adicionar Categoria no Fórum</h3>
              <button
                onClick={() => setShowAddCategoryModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddCategory} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome da Categoria
                </label>
                <input
                  type="text"
                  required
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Ex.: APIs, Cloud, Financeiro, Suporte..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddCategoryModal(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isSubmittingCategory}>
                  {isSubmittingCategory ? 'Salvando...' : 'Salvar Categoria'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  )
}
