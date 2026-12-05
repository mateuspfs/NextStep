import { useState, useEffect, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  Plus,
  ThumbsUp,
  ThumbsDown,
  AlertTriangle,
  Trash2,
  Pencil,
  X,
  FileText,
  BarChart3,
} from 'lucide-react'
import Card from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import DescriptionField from '../components/ui/DescriptionField'
import DescriptionRenderer from '../components/ui/DescriptionRenderer'
import ImageUploadField from '../components/ui/ImageUploadField'
import ImageFullscreenModal from '../components/ui/ImageFullscreenModal'
import { useAuth } from '../contexts/AuthContext'
import { forumApi, caseStudiesApi, categoriesApi, resolveMediaUrl, formatBrazilDateTime, Category } from '../services/api'
import { getItemVote, toggleItemVote } from '../utils/nexpStore'
import { showToast, showConfirm } from '../utils/toast'

export interface CaseStudy {
  id: number | string
  title: string
  subtitle?: string
  description: string
  fullContent?: string
  author: string
  authorId?: string
  date: string
  category: string
  categoryId?: string
  type?: 'Estudo de Caso' | 'Artigo' | 'Erro Comum'
  rawType?: number
  image: string
  rawImageUrl?: string
}

export interface ForumComment {
  id: string | number
  author: string
  time: string
  content: string
  votes: number
  isSolution?: boolean
}

export interface ForumQuestion {
  id: number | string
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
  comments: ForumComment[]
}

export interface CommonErrorItem {
  id: number | string
  title: string
  description: string
  type: 'error' | 'warning'
  category: string
  severity: 'Crítico' | 'Moderado' | 'Aviso'
  solution: string
  stepsToFix?: string[]
  source: 'Sistema' | 'Fórum'
  relatedForumId?: number | string
  authorId?: string
}

const initialCaseStudies: CaseStudy[] = [
  {
    id: 1,
    title: 'Reestruturação da Campanha Q4: Superando o Burnout Criativo',
    subtitle: 'Gestão ágil de time criativo em momentos de alta pressão',
    description: 'Uma análise detalhada sobre como o time de criação pivotou a estratégia após 3 semanas de estagnação...',
    fullContent: `
      <p>Durante o quarto trimestre, a equipe de marketing e criação enfrentou um bloqueio severo de entregas devido à sobrecarga de demandas simultâneas.</p>
      <h4>Diagnóstico e Mudança de Rota</h4>
      <p>Em vez de manter sprints tradicionais de 2 semanas, adotamos ciclos diários de sincronização (standups de 10 minutos) e matriz de priorização ICE (Impacto, Confiança e Facilidade).</p>
      <h4>Resultados Obtidos</h4>
      <p>Houve uma redução de 40% no retrabalho e entrega da campanha 4 dias antes do prazo estipulado com engajamento recorde de 28% superior ao Q3.</p>
    `,
    author: 'Marcos Lima',
    date: '12 Out 2023',
    category: 'Marketing',
    image: 'https://images.unsplash.com/photo-1552664730-d307ca884978?w=400&h=200&fit=crop',
  },
  {
    id: 2,
    title: 'Migração de Servidores: Minimizando o Downtime Crítico',
    subtitle: 'Estratégia de migração zero-downtime com proxy reverso',
    description: 'Protocolos estabelecidos durante a transição de infraestrutura que garantiram 99.9% de disponibilidade.',
    fullContent: `
      <p>A migração dos bancos de dados relacionais e clusters de aplicação para a nova infraestrutura em nuvem exigia planejamento milimétrico.</p>
      <h4>Estratégia de Canary e Blue-Green</h4>
      <p>Implementamos balanceadores de carga com tráfego gradual e sincronização contínua com CDC (Change Data Capture) para evitar perda de dados transacionais.</p>
      <h4>Aprendizados Principais</h4>
      <p>Documentamos todos os passos no Guia de Contingência de Infraestrutura e reduzimos a janela de manutenção crítica para apenas 8 minutos.</p>
    `,
    author: 'Carla Mendes',
    date: '05 Out 2023',
    category: 'Tecnologia & DevOps',
    image: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=400&h=200&fit=crop',
  },
]

const initialCommonErrors: CommonErrorItem[] = [
  {
    id: 1,
    title: 'Falha de Sincronização CMS',
    description: 'Ocorre quando o cache do servidor excede 5GB.',
    type: 'error',
    category: 'Infraestrutura',
    severity: 'Crítico',
    solution: 'Limpeza forçada do cache de arquivos temporários e purga na CDN.',
    stepsToFix: [
      'Acesse o servidor de aplicação via SSH ou painel administrativo.',
      'Execute o comando de expurgo do cache: "npm run cache:clear" ou acesse /admin/cache/flush.',
      'Verifique se o volume de disco liberou ao menos 20% do espaço.',
      'Reinicie os workers de sincronização em segundo plano.'
    ],
    source: 'Sistema'
  },
  {
    id: 2,
    title: 'Erro de Formatação PDF',
    description: 'Imagens em CMYK podem quebrar a exportação.',
    type: 'warning',
    category: 'Design & Mídia',
    severity: 'Aviso',
    solution: 'Converter perfis de cores das imagens para sRGB antes do upload.',
    stepsToFix: [
      'Abra a imagem no Photoshop, GIMP ou ferramenta de compressão.',
      'Altere o modo de cores de CMYK para RGB (sRGB IEC61966-2.1).',
      'Exporte em formato PNG ou WebP com 72 ou 144 DPI.',
      'Faça novo upload e gere a prévia do PDF.'
    ],
    source: 'Sistema'
  },
  {
    id: 3,
    title: 'Timeout na API de Tradução',
    description: 'Latência alta detectada nos servidores da AWS.',
    type: 'error',
    category: 'Integrações',
    severity: 'Crítico',
    solution: 'Habilitar retry com exponential backoff e fallback local.',
    stepsToFix: [
      'Aumente o timeout da requisição HTTP de 3s para 8s no arquivo de configuração.',
      'Ative a política de repetição com recuo exponencial (até 3 tentativas).',
      'Defina o cache em memória (Redis) para traduções de termos comuns.'
    ],
    source: 'Sistema'
  },
  {
    id: 4,
    title: 'Latência de Webhooks em Pagamentos',
    description: 'Falha de comunicação entre sandbox e módulo de logística legado.',
    type: 'error',
    category: 'Integrações',
    severity: 'Crítico',
    solution: 'Fila assíncrona (RabbitMQ/SQS) desacoplando o recebimento de webhooks do processamento síncrono.',
    stepsToFix: [
      'Receba o webhook e responda com HTTP 200 imediatamente após validar a assinatura.',
      'Publique a mensagem do evento na fila de eventos da aplicação.',
      'Consuma a fila com workers dedicados para persistência no banco legado.'
    ],
    source: 'Fórum',
    relatedForumId: 1
  }
]

export default function KnowledgeBase() {
  const { user, token } = useAuth()
  const navigate = useNavigate()

  // State for Known Errors and Case Studies (persisted in DB via API)
  const [commonErrors, setCommonErrors] = useState<CommonErrorItem[]>(initialCommonErrors)
  const [caseStudiesList, setCaseStudiesList] = useState<CaseStudy[]>(initialCaseStudies)
  const [apiCategories, setApiCategories] = useState<Category[]>([])
  const [coverFullscreenUrl, setCoverFullscreenUrl] = useState<string | null>(null)
  const [errorCategories, setErrorCategories] = useState<string[]>([
    'Tecnologia & DevOps',
    'Integrações',
    'Infraestrutura',
    'Segurança',
  ])

  const fetchKnowledgeData = useCallback(async () => {
    try {
      const [errorsRes, casesRes, catsRes] = await Promise.all([
        forumApi.getKnownErrors(token || undefined),
        caseStudiesApi.getAll(token || undefined),
        categoriesApi.getAll(token || undefined).catch(() => []),
      ])

      if (errorsRes && errorsRes.length > 0) {
        setCommonErrors(errorsRes)
      }

      if (casesRes !== null && casesRes !== undefined) {
        const approvedCases = casesRes.filter((c) => c.status === undefined || c.status === 1)
        const mappedCases: CaseStudy[] = approvedCases.map((c) => ({
          id: c.id,
          title: c.title,
          subtitle: c.subtitle || 'Conteúdo documentado',
          description: c.description.replace(/<[^>]+>/g, '').slice(0, 140) + '...',
          fullContent: c.description,
          author: c.authorName || 'Colaborador',
          authorId: c.authorId,
          date: formatBrazilDateTime(c.createdAt),
          category: c.categoryName || 'Tecnologia & DevOps',
          categoryId: c.categoryId,
          type: c.type === 1 ? 'Artigo' : c.type === 2 ? 'Erro Comum' : 'Estudo de Caso',
          rawType: c.type ?? 0,
          image: resolveMediaUrl(c.imageUrl) || 'https://images.unsplash.com/photo-1552664730-d307ca884978?w=400&h=200&fit=crop',
          rawImageUrl: c.imageUrl || '',
        }))
        setCaseStudiesList(mappedCases)
      }

      if (catsRes && catsRes.length > 0) {
        setApiCategories(catsRes)
      }

      const apiCatNames = (catsRes || []).map((c) => c.name).filter(Boolean)
      const errCatNames = (errorsRes || []).map((e) => e.category).filter(Boolean)
      if (apiCatNames.length > 0 || errCatNames.length > 0) {
        setAvailableTags((prev) => Array.from(new Set([...prev, ...apiCatNames])))
        setErrorCategories((prev) => Array.from(new Set([...prev, ...apiCatNames, ...errCatNames])))
      }
    } catch (err) {
      console.error('Erro ao carregar base de conhecimento do banco de dados:', err)
    }
  }, [token])

  useEffect(() => {
    fetchKnowledgeData()
  }, [fetchKnowledgeData])

  // Modals
  const [selectedError, setSelectedError] = useState<CommonErrorItem | null>(null)
  const [selectedCaseStudy, setSelectedCaseStudy] = useState<CaseStudy | null>(null)
  const [showAllCasesModal, setShowAllCasesModal] = useState(false)
  const [showAllErrorsModal, setShowAllErrorsModal] = useState(false)
  const [showNewErrorModal, setShowNewErrorModal] = useState(false)

  // Filters for Collaborative Base (Case Studies, Articles, Common Errors)
  const [kbSearch, setKbSearch] = useState('')
  const [kbCategoryFilter, setKbCategoryFilter] = useState('Todas')
  const [kbTypeFilter, setKbTypeFilter] = useState<'Todos' | 'Estudo de Caso' | 'Artigo' | 'Erro Comum'>('Todos')
  const [kbPage, setKbPage] = useState(1)
  const KB_PER_PAGE = 30
  const [showKbBestPracticesModal, setShowKbBestPracticesModal] = useState(false)
  const [showKbAddCategoryModal, setShowKbAddCategoryModal] = useState(false)
  const [newKbCategoryName, setNewKbCategoryName] = useState('')
  const [isSubmittingCategory, setIsSubmittingCategory] = useState(false)
  const [, setKbVoteTick] = useState(0)
  const isAdmin = user?.role === 'Admin'

  // Filters for Known Errors
  const [errorFilterType, setErrorFilterType] = useState<'Todos' | 'Críticos' | 'Avisos' | 'Fórum'>('Todos')
  const [errorCategoryFilter, setErrorCategoryFilter] = useState('Todas')
  const [errorSearch, setErrorSearch] = useState('')

  // New / Edit Error Form
  const [editingError, setEditingError] = useState<CommonErrorItem | null>(null)
  const [newErrorTitle, setNewErrorTitle] = useState('')
  const [newErrorDesc, setNewErrorDesc] = useState('')
  const [newErrorType, setNewErrorType] = useState<'error' | 'warning'>('error')
  const [newErrorCat, setNewErrorCat] = useState('Tecnologia & DevOps')
  const [newErrorSolution, setNewErrorSolution] = useState('')
  const [isSubmittingError, setIsSubmittingError] = useState(false)

  // Edit Case Study / Article Modal
  const [editingCaseStudy, setEditingCaseStudy] = useState<CaseStudy | null>(null)
  const [editCaseTitle, setEditCaseTitle] = useState('')
  const [editCaseSubtitle, setEditCaseSubtitle] = useState('')
  const [editCaseCategoryId, setEditCaseCategoryId] = useState('')
  const [editCaseType, setEditCaseType] = useState<number>(0)
  const [editCaseImageUrl, setEditCaseImageUrl] = useState('')
  const [editCaseContent, setEditCaseContent] = useState('')
  const [isSavingCaseEdit, setIsSavingCaseEdit] = useState(false)

  const canEditCaseStudy = (study: CaseStudy) =>
    isAdmin || Boolean(user?.id && study.authorId && String(study.authorId) === String(user.id))

  const canEditKnownError = (err: CommonErrorItem) =>
    isAdmin || Boolean(user?.id && err.authorId && String(err.authorId) === String(user.id))

  const handleOpenEditError = (err: CommonErrorItem) => {
    if (!canEditKnownError(err)) return
    setEditingError(err)
    setNewErrorTitle(err.title)
    setNewErrorDesc(err.description)
    setNewErrorType(err.type)
    setNewErrorCat(err.category || 'Tecnologia & DevOps')
    setNewErrorSolution(err.solution)
    setSelectedError(null)
    setShowNewErrorModal(true)
  }

  const handleOpenEditCaseStudy = (study: CaseStudy) => {
    if (!canEditCaseStudy(study)) return
    setEditingCaseStudy(study)
    setEditCaseTitle(study.title)
    setEditCaseSubtitle(study.subtitle || '')
    setEditCaseCategoryId(
      study.categoryId ||
        apiCategories.find((c) => c.name === study.category)?.id ||
        apiCategories[0]?.id ||
        ''
    )
    setEditCaseType(
      study.rawType !== undefined
        ? study.rawType
        : study.type === 'Artigo'
        ? 1
        : study.type === 'Erro Comum'
        ? 2
        : 0
    )
    setEditCaseImageUrl(study.rawImageUrl || '')
    setEditCaseContent(study.fullContent || study.description)
    setSelectedCaseStudy(null)
  }

  const handleSaveCaseStudy = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingCaseStudy || isSavingCaseEdit || !editCaseTitle.trim() || !editCaseContent.trim()) return
    setIsSavingCaseEdit(true)
    try {
      await caseStudiesApi.update(
        String(editingCaseStudy.id),
        {
          title: editCaseTitle.trim(),
          subtitle: editCaseSubtitle.trim(),
          content: editCaseContent.trim(),
          categoryId: editCaseCategoryId || undefined,
          type: editCaseType,
          imageUrl: editCaseImageUrl.trim(),
        },
        token || undefined
      )
      setEditingCaseStudy(null)
      await fetchKnowledgeData()
      showToast('Conteúdo atualizado com sucesso!', { type: 'success', subtitle: editCaseTitle.trim() })
    } catch {
      // toast exibido pelo apiRequest
    } finally {
      setIsSavingCaseEdit(false)
    }
  }

  const handleDeleteCaseStudy = async (study: CaseStudy) => {
    if (!isAdmin) return
    const ok = await showConfirm({
      title: 'Excluir Conteúdo?',
      message: `Tem certeza que deseja excluir permanentemente "${study.title}" da Base de Conhecimento?`,
      confirmText: 'Sim, Excluir',
      cancelText: 'Cancelar',
      variant: 'danger',
    })
    if (!ok) return
    try {
      await caseStudiesApi.delete(String(study.id), token || undefined)
      setCaseStudiesList((prev) => prev.filter((c) => String(c.id) !== String(study.id)))
      setSelectedCaseStudy(null)
      showToast('Conteúdo excluído com sucesso!', { type: 'info', subtitle: study.title })
    } catch {
      // toast exibido pelo apiRequest
    }
  }

  const handleDeleteKnownError = async (errorId: string | number) => {
    if (!isAdmin) return
    const ok = await showConfirm({
      title: 'Excluir Erro Conhecido?',
      message: 'Tem certeza que deseja remover este erro conhecido do catálogo?',
      confirmText: 'Sim, Excluir',
      cancelText: 'Cancelar',
      variant: 'danger',
    })
    if (!ok) return
    try {
      await forumApi.deleteKnownError(errorId, token || undefined)
    } catch {
      // fallback local
    }
    setCommonErrors((prev) => prev.filter((e) => String(e.id) !== String(errorId)))
    if (selectedError && String(selectedError.id) === String(errorId)) {
      setSelectedError(null)
    }
    showToast('Erro conhecido excluído', { type: 'info' })
  }

  // Add or update known error (persisted in DB)
  const handleCreateError = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmittingError || !newErrorTitle.trim() || !newErrorDesc.trim() || !newErrorSolution.trim()) return

    setIsSubmittingError(true)
    try {
      if (editingError) {
        const updatedError = await forumApi.updateKnownError(
          editingError.id,
          {
            title: newErrorTitle.trim(),
            description: newErrorDesc.trim(),
            type: newErrorType,
            category: newErrorCat,
            solution: newErrorSolution.trim(),
          },
          token || undefined
        )
        setCommonErrors((prev) =>
          prev.map((item) => (String(item.id) === String(editingError.id) ? updatedError : item))
        )
        setEditingError(null)
        setShowNewErrorModal(false)
        setNewErrorTitle('')
        setNewErrorDesc('')
        setNewErrorSolution('')
        showToast('Erro conhecido atualizado com sucesso!', { type: 'success', subtitle: updatedError.title })
      } else {
        const createdError = await forumApi.createKnownError(
          {
            title: newErrorTitle.trim(),
            description: newErrorDesc.trim(),
            type: newErrorType,
            category: newErrorCat,
            solution: newErrorSolution.trim(),
            source: 'Sistema',
            stepsToFix: [
              'Identificar a ocorrência e isolar a causa primária.',
              newErrorSolution.trim(),
              'Validar a estabilidade do serviço após aplicação.',
            ],
          },
          token || undefined
        )

        setCommonErrors((prev) => [createdError, ...prev])
        setShowNewErrorModal(false)
        setNewErrorTitle('')
        setNewErrorDesc('')
        setNewErrorSolution('')
        showToast('Erro conhecido cadastrado com sucesso!', { type: 'success', subtitle: createdError.title })
      }
    } catch (err) {
      console.error('Erro ao salvar erro conhecido no banco de dados:', err)
      showToast('Erro ao salvar erro conhecido.', { type: 'error' })
    } finally {
      setIsSubmittingError(false)
    }
  }

  // Filtered Common Errors
  const filteredCommonErrors = commonErrors.filter((err) => {
    if (errorFilterType === 'Críticos' && err.type !== 'error') return false
    if (errorFilterType === 'Avisos' && err.type !== 'warning') return false
    if (errorFilterType === 'Fórum' && err.source !== 'Fórum') return false
    if (errorCategoryFilter !== 'Todas' && err.category !== errorCategoryFilter) return false

    if (errorSearch) {
      const q = errorSearch.toLowerCase()
      return (
        err.title.toLowerCase().includes(q) ||
        err.description.toLowerCase().includes(q) ||
        err.category.toLowerCase().includes(q)
      )
    }
    return true
  })

  const [availableTags, setAvailableTags] = useState<string[]>([
    'Todas',
    'Integrações',
    'Recursos Humanos',
    'Tecnologia & DevOps',
    'Marketing',
    'Infraestrutura',
    'Editorial',
  ])

  const filteredKbItems = caseStudiesList.filter((item) => {
    const itemType = item.type || 'Estudo de Caso'
    if (kbTypeFilter !== 'Todos' && itemType !== kbTypeFilter) return false
    if (kbCategoryFilter !== 'Todas' && item.category !== kbCategoryFilter) return false
    if (kbSearch.trim()) {
      const q = kbSearch.toLowerCase()
      const match =
        item.title.toLowerCase().includes(q) ||
        (item.subtitle || '').toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.fullContent || '').toLowerCase().includes(q)
      if (!match) return false
    }
    return true
  })

  const totalKbPages = Math.max(1, Math.ceil(filteredKbItems.length / KB_PER_PAGE))
  const paginatedKbItems = filteredKbItems.slice((kbPage - 1) * KB_PER_PAGE, kbPage * KB_PER_PAGE)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500 uppercase tracking-wide mb-1">Central de Inteligência</p>
          <h1 className="text-3xl font-bold text-slate-900">Base de Conhecimento Colaborativa</h1>
          <p className="text-slate-600 mt-1">
            Explore Estudos de Caso, Artigos e Erros Comuns, consulte soluções e publique conhecimentos da equipe.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" onClick={() => setShowKbBestPracticesModal(true)}>
            <BookOpen className="w-4 h-4 mr-1.5" /> Boas Práticas
          </Button>
          {isAdmin && (
            <Button variant="outline" onClick={() => setShowKbAddCategoryModal(true)}>
              <Plus className="w-4 h-4 mr-1.5" /> Adicionar Categoria
            </Button>
          )}
          <Link to="/submit-case">
            <Button className="shadow-sm">
              <Plus className="w-4 h-4 mr-2" />
              Adicionar Novo
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column - 2/3 width */}
        <div className="lg:col-span-2 space-y-6">
          {/* Collaborative Knowledge Base: Case Studies, Articles & Common Errors */}
          <Card className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">Estudos de Caso, Artigos & Erros Comuns</h3>
                  <p className="text-xs text-slate-500">
                    Exibindo {paginatedKbItems.length} de {filteredKbItems.length} publicações (até {KB_PER_PAGE} por página)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Link to="/submit-case">
                  <Button variant="outline" size="sm" className="text-xs">
                    + Adicionar Novo
                  </Button>
                </Link>
                <Button variant="outline" size="sm" onClick={() => setShowAllCasesModal(true)}>
                  Catálogo ({caseStudiesList.length})
                </Button>
              </div>
            </div>

            {/* Search + Category & Type Filters */}
            <div className="flex flex-col sm:flex-row gap-2.5 mb-4">
              <input
                type="text"
                value={kbSearch}
                onChange={(e) => {
                  setKbSearch(e.target.value)
                  setKbPage(1)
                }}
                placeholder="Buscar palavras em estudos de caso, artigos ou erros..."
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
              <select
                value={kbTypeFilter}
                onChange={(e) => {
                  setKbTypeFilter(e.target.value as typeof kbTypeFilter)
                  setKbPage(1)
                }}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="Todos">Todos os Tipos</option>
                <option value="Estudo de Caso">Estudo de Caso</option>
                <option value="Artigo">Artigo</option>
                <option value="Erro Comum">Erro Comum</option>
              </select>
              <select
                value={kbCategoryFilter}
                onChange={(e) => {
                  setKbCategoryFilter(e.target.value)
                  setKbPage(1)
                }}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {availableTags.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'Todas' ? 'Todas as Categorias' : cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {paginatedKbItems.map((study) => {
                const vote = getItemVote(`kb_${study.id}`)
                return (
                  <div
                    key={study.id}
                    onClick={() => setSelectedCaseStudy(study)}
                    className="group cursor-pointer border border-slate-100 p-3 rounded-xl hover:border-blue-300 hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-video bg-slate-100 rounded-lg mb-3 overflow-hidden relative group/img">
                        <img
                          src={study.image}
                          alt={study.title}
                          onClick={(e) => {
                            e.stopPropagation()
                            setCoverFullscreenUrl(study.image)
                          }}
                          className="w-full h-full object-cover group-hover/img:scale-105 transition-transform duration-300 cursor-zoom-in"
                          title="Clique para ver a capa em tela cheia"
                        />
                        <span className="absolute top-2 left-2 bg-slate-900/80 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          {study.type || 'Estudo de Caso'}
                        </span>
                      </div>
                      <Badge variant="info" className="mb-2">{study.category}</Badge>
                      <h4 className="font-semibold text-slate-900 mb-1 group-hover:text-blue-600 transition-colors line-clamp-1">
                        {study.title}
                      </h4>
                      <p className="text-sm text-slate-600 mb-2 line-clamp-2">{study.description}</p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 mt-2">
                      <p className="text-xs text-slate-500">Por: {study.author} • {study.date}</p>
                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => {
                            toggleItemVote(`kb_${study.id}`, 'like')
                            setKbVoteTick((t) => t + 1)
                          }}
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border inline-flex items-center gap-1 ${
                            vote.userVote === 'like'
                              ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-emerald-50'
                          }`}
                        >
                          <ThumbsUp className="w-3 h-3" /> {vote.likes}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            toggleItemVote(`kb_${study.id}`, 'dislike')
                            setKbVoteTick((t) => t + 1)
                          }}
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border inline-flex items-center gap-1 ${
                            vote.userVote === 'dislike'
                              ? 'bg-red-100 border-red-300 text-red-800'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-red-50'
                          }`}
                        >
                          <ThumbsDown className="w-3 h-3" /> {vote.dislikes}
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {totalKbPages > 1 && (
              <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100">
                <span className="text-xs text-slate-500">
                  Página {kbPage} de {totalKbPages}
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={kbPage <= 1} onClick={() => setKbPage((p) => p - 1)}>
                    Anterior
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={kbPage >= totalKbPages}
                    onClick={() => setKbPage((p) => p + 1)}
                  >
                    Próxima
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Right column - 1/3 width (Erros Conhecidos) */}
        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs text-slate-500 uppercase tracking-wide font-semibold">Resolução Rápida</p>
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <button
                    onClick={() => setShowKbAddCategoryModal(true)}
                    className="text-xs text-slate-600 hover:text-blue-600 hover:underline font-medium"
                  >
                    + Categoria
                  </button>
                )}
                <button
                  onClick={() => {
                    setEditingError(null)
                    setNewErrorTitle('')
                    setNewErrorDesc('')
                    setNewErrorSolution('')
                    setShowNewErrorModal(true)
                  }}
                  className="text-xs text-blue-600 hover:underline font-semibold"
                >
                  + Novo Erro
                </button>
              </div>
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mb-3">Erros Conhecidos</h3>

            {/* Error filter tabs */}
            <div className="flex bg-slate-100 p-1 rounded-lg gap-1 mb-3 text-xs">
              {(['Todos', 'Críticos', 'Avisos', 'Fórum'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setErrorFilterType(mode)}
                  className={`flex-1 py-1 rounded-md font-medium transition-all ${
                    errorFilterType === mode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {/* Error Search & Category Filter */}
            <div className="space-y-2 mb-3">
              <div className="relative">
                <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  placeholder="Pesquisar incidentes conhecidos..."
                  value={errorSearch}
                  onChange={(e) => setErrorSearch(e.target.value)}
                  className="w-full pl-8 pr-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-blue-500"
                />
              </div>
              <select
                value={errorCategoryFilter}
                onChange={(e) => setErrorCategoryFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-blue-500"
              >
                <option value="Todas">Todas as Categorias de Erros</option>
                {errorCategories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            {/* Error List */}
            <div className="space-y-3">
              {filteredCommonErrors.slice(0, 4).map((error) => (
                <div
                  key={error.id}
                  className={`p-3 rounded-lg border-l-4 transition-all ${
                    error.type === 'error' ? 'bg-red-50/80 border-red-500' : 'bg-yellow-50/80 border-yellow-500'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <svg className={`w-5 h-5 mt-0.5 shrink-0 ${error.type === 'error' ? 'text-red-500' : 'text-yellow-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <p className="text-sm font-semibold text-slate-900 truncate">{error.title}</p>
                        {error.source === 'Fórum' && (
                          <span className="text-[10px] bg-blue-100 text-blue-700 font-bold px-1.5 py-0.5 rounded">Fórum</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">{error.description}</p>
                      <button
                        onClick={() => setSelectedError(error)}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline mt-1.5 flex items-center gap-1"
                      >
                        Ver Solução e Passos
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {filteredCommonErrors.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-4">Nenhum erro encontrado com os filtros atuais.</p>
              )}
            </div>

            <Button
              variant="outline"
              className="w-full mt-4 text-xs font-semibold"
              onClick={() => setShowAllErrorsModal(true)}
            >
              Ver Todos os Erros ({commonErrors.length})
            </Button>
          </Card>
        </div>
      </div>

      {/* MODAL 3: Known Error Solution View */}
      {selectedError && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className={`px-2 py-0.5 text-xs font-bold rounded-full ${
                    selectedError.type === 'error' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-800'
                  }`}>
                    {selectedError.severity}
                  </span>
                  <Badge variant="info">{selectedError.category}</Badge>
                  {selectedError.source === 'Fórum' && (
                    <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                      Origem: Fórum
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-bold text-slate-900">{selectedError.title}</h3>
              </div>
              <button onClick={() => setSelectedError(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg text-xs text-slate-600 border border-slate-100">
              <strong className="block mb-1 text-slate-800">Sintoma:</strong>
              <DescriptionRenderer content={selectedError.description} />
            </div>

            <div className="p-4 bg-green-50/80 border border-green-200 rounded-xl space-y-2">
              <h5 className="font-bold text-sm text-green-900 flex items-center gap-1.5">
                <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Solução Recomendada
              </h5>
              <div className="text-xs text-green-900 leading-relaxed font-medium">
                <DescriptionRenderer content={selectedError.solution} />
              </div>
            </div>

            {selectedError.stepsToFix && selectedError.stepsToFix.length > 0 && (
              <div className="space-y-1.5">
                <h6 className="text-xs font-bold text-slate-900">Passos de Resolução:</h6>
                <ol className="space-y-1.5">
                  {selectedError.stepsToFix.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-slate-700 bg-slate-50 p-2 rounded">
                      <span className="font-bold text-blue-600">{idx + 1}.</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="flex justify-between items-center pt-2 border-t border-slate-100">
              <div className="flex items-center gap-3">
                {selectedError.relatedForumId && (
                  <button
                    onClick={() => {
                      const qId = selectedError.relatedForumId
                      setSelectedError(null)
                      navigate(`/forum?questionId=${qId}`)
                    }}
                    className="text-xs text-blue-600 hover:underline font-semibold flex items-center gap-1"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                    </svg>
                    Ver Discussão no Fórum
                  </button>
                )}
                {canEditKnownError(selectedError) && (
                  <button
                    type="button"
                    onClick={() => handleOpenEditError(selectedError)}
                    className="text-xs text-blue-600 hover:underline font-semibold inline-flex items-center gap-1"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Editar Erro
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDeleteKnownError(selectedError.id)}
                    className="text-xs text-red-600 hover:underline font-semibold inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Excluir Erro
                  </button>
                )}
              </div>
              <Button onClick={() => setSelectedError(null)}>Fechar</Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: All Known Errors Catalog */}
      {showAllErrorsModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-slate-900">Catálogo Geral de Erros Conhecidos</h3>
                <p className="text-xs text-slate-500">Mapeamento corporativo de incidentes e guias de resolução rápida</p>
              </div>
              <button onClick={() => setShowAllErrorsModal(false)} className="text-slate-400 hover:text-slate-600">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Pesquisar entre todos os erros catalogados..."
                  value={errorSearch}
                  onChange={(e) => setErrorSearch(e.target.value)}
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
                <Button size="sm" onClick={() => {
                  setShowAllErrorsModal(false)
                  setEditingError(null)
                  setNewErrorTitle('')
                  setNewErrorDesc('')
                  setNewErrorSolution('')
                  setShowNewErrorModal(true)
                }}>
                  + Novo Erro
                </Button>
              </div>

              <div className="space-y-3">
                {filteredCommonErrors.map((err) => (
                  <div key={err.id} className="p-4 border rounded-xl hover:border-blue-300 transition-all bg-slate-50/50">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 text-xs font-bold rounded-full ${
                          err.type === 'error' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-800'
                        }`}>
                          {err.severity}
                        </span>
                        <Badge variant="info">{err.category}</Badge>
                        {err.source === 'Fórum' && (
                          <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">Fórum</span>
                        )}
                      </div>
                      <button
                        onClick={() => {
                          setShowAllErrorsModal(false)
                          setSelectedError(err)
                        }}
                        className="text-xs font-bold text-blue-600 hover:underline"
                      >
                        Ver Solução Detalhada →
                      </button>
                    </div>
                    <h5 className="font-bold text-slate-900 text-sm">{err.title}</h5>
                    <p className="text-xs text-slate-600 mt-0.5">{err.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Register New Known Error directly */}
      {showNewErrorModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xl font-bold text-slate-900">
                {editingError ? 'Editar Erro Conhecido' : 'Cadastrar Erro Conhecido'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingError(null)
                  setShowNewErrorModal(false)
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleCreateError} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Título do Erro *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Falha de autenticação OAuth2 no portal legado"
                  value={newErrorTitle}
                  onChange={(e) => setNewErrorTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Severidade</label>
                  <select
                    value={newErrorType}
                    onChange={(e) => setNewErrorType(e.target.value as 'error' | 'warning')}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  >
                    <option value="error">Crítico (Erro)</option>
                    <option value="warning">Moderado (Aviso)</option>
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-medium text-slate-700">Categoria</label>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setShowKbAddCategoryModal(true)}
                        className="text-xs font-semibold text-blue-600 hover:underline"
                      >
                        + Nova Categoria
                      </button>
                    )}
                  </div>
                  <select
                    value={newErrorCat}
                    onChange={(e) => setNewErrorCat(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  >
                    {errorCategories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <DescriptionField
                label="Descrição / Causa do Problema"
                required
                rows={2}
                placeholder="Explique sob quais circunstâncias o erro ocorre... Suporta inserção de imagens."
                value={newErrorDesc}
                onChange={setNewErrorDesc}
              />

              <DescriptionField
                label="Solução Homologada"
                required
                rows={3}
                placeholder="Instruções claras para contornar ou resolver o problema... Suporta inserção de imagens."
                value={newErrorSolution}
                onChange={setNewErrorSolution}
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditingError(null)
                    setShowNewErrorModal(false)
                  }}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isSubmittingError}>
                  {isSubmittingError
                    ? 'Salvando...'
                    : editingError
                    ? 'Salvar Alterações'
                    : 'Cadastrar no Catálogo'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: Case Study Reader */}
      {selectedCaseStudy && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col">
            <div className="relative aspect-video w-full overflow-hidden rounded-t-xl bg-slate-900">
              <img
                src={selectedCaseStudy.image}
                alt={selectedCaseStudy.title}
                onClick={() => setCoverFullscreenUrl(selectedCaseStudy.image)}
                className="w-full h-full object-cover opacity-90 cursor-zoom-in hover:opacity-100 transition-opacity"
                title="Clique para visualizar a imagem em tela cheia"
              />
              <button
                onClick={() => setSelectedCaseStudy(null)}
                className="absolute top-3 right-3 bg-black/60 text-white hover:bg-black/80 p-2 rounded-full transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="flex items-center gap-2">
                <Badge variant="info">{selectedCaseStudy.category}</Badge>
                <span className="text-xs text-slate-500">
                  Por {selectedCaseStudy.author} • {selectedCaseStudy.date}
                </span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">{selectedCaseStudy.title}</h2>
              {selectedCaseStudy.subtitle && (
                <p className="text-sm font-semibold text-blue-600">{selectedCaseStudy.subtitle}</p>
              )}
              <div className="pt-2 border-t border-slate-100">
                <DescriptionRenderer content={selectedCaseStudy.fullContent || selectedCaseStudy.description} />
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {canEditCaseStudy(selectedCaseStudy) && (
                  <button
                    type="button"
                    onClick={() => handleOpenEditCaseStudy(selectedCaseStudy)}
                    className="px-3 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Editar Conteúdo
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCaseStudy(selectedCaseStudy)}
                    className="px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Excluir
                  </button>
                )}
              </div>
              <Button onClick={() => setSelectedCaseStudy(null)}>Fechar Leitura</Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Editar Estudo de Caso / Artigo / Erro Comum */}
      {editingCaseStudy && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xl font-bold text-slate-900">Editar Conteúdo da Base</h3>
              <button
                type="button"
                onClick={() => setEditingCaseStudy(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCaseStudy} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Título *</label>
                  <input
                    type="text"
                    required
                    value={editCaseTitle}
                    onChange={(e) => setEditCaseTitle(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Subtítulo / Objetivo</label>
                  <input
                    type="text"
                    value={editCaseSubtitle}
                    onChange={(e) => setEditCaseSubtitle(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo de Publicação</label>
                  <select
                    value={editCaseType}
                    onChange={(e) => setEditCaseType(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                  >
                    <option value={0}>Estudo de Caso</option>
                    <option value={1}>Artigo Técnico</option>
                    <option value={2}>Erro Comum</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Categoria</label>
                  <select
                    value={editCaseCategoryId}
                    onChange={(e) => setEditCaseCategoryId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                  >
                    {apiCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <ImageUploadField
                label="Imagem de Capa (opcional)"
                value={editCaseImageUrl}
                onChange={setEditCaseImageUrl}
                uploadLabel="Alterar Capa"
                emptyText="Nenhuma imagem de capa"
                shape="banner"
              />

              <DescriptionField
                label="Conteúdo e Detalhamento Técnico"
                required
                value={editCaseContent}
                onChange={setEditCaseContent}
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <Button type="button" variant="outline" onClick={() => setEditingCaseStudy(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isSavingCaseEdit}>
                  {isSavingCaseEdit ? 'Salvando...' : 'Salvar Alterações'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 7: All Case Studies List */}
      {showAllCasesModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-slate-900">Todos os Estudos de Caso</h3>
                <p className="text-xs text-slate-500">Histórico completo de casos documentados pela organização</p>
              </div>
              <div className="flex items-center gap-3">
                <Link to="/submit-case" onClick={() => setShowAllCasesModal(false)}>
                  <Button size="sm">+ Submeter Estudo</Button>
                </Link>
                <button onClick={() => setShowAllCasesModal(false)} className="text-slate-400 hover:text-slate-600">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
              {caseStudiesList.map((study) => (
                <div
                  key={study.id}
                  onClick={() => {
                    setShowAllCasesModal(false)
                    setSelectedCaseStudy(study)
                  }}
                  className="border border-slate-200 rounded-xl p-3 hover:border-blue-400 hover:shadow-md cursor-pointer transition-all"
                >
                  <img
                    src={study.image}
                    alt={study.title}
                    onClick={(e) => {
                      e.stopPropagation()
                      setCoverFullscreenUrl(study.image)
                    }}
                    className="w-full aspect-video object-cover rounded-lg mb-2 cursor-zoom-in hover:opacity-95 transition-opacity"
                    title="Clique para ver a capa em tela cheia"
                  />
                  <Badge variant="info" className="mb-1">{study.category}</Badge>
                  <h4 className="font-bold text-slate-900 text-sm line-clamp-1">{study.title}</h4>
                  <p className="text-xs text-slate-600 line-clamp-2 mt-1">{study.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Boas Práticas da Base de Conhecimento */}
      {showKbBestPracticesModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-blue-600" /> Boas Práticas — Base de Conhecimento Colaborativa
              </h3>
              <button onClick={() => setShowKbBestPracticesModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Para garantir a padronização na plataforma, siga as diretrizes que diferenciam cada formato:
            </p>
            <div className="space-y-3 text-xs text-slate-700">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl">
                <h4 className="font-bold text-blue-900 text-sm flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-blue-700" /> Estudo de Caso
                </h4>
                <p className="mt-1">Documenta uma situação real vivenciada pelo time, decisões tomadas e resultados medidos.</p>
              </div>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                <h4 className="font-bold text-emerald-900 text-sm flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-emerald-700" /> Artigo Técnico
                </h4>
                <p className="mt-1">Guia conceitual, tutorial técnico, boas práticas de arquitetura ou padrão operacional.</p>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
                <h4 className="font-bold text-amber-900 text-sm flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700" /> Erro Comum
                </h4>
                <p className="mt-1">Descreve o sintoma exato da falha, causa raiz identificada e passo a passo de resolução.</p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button size="sm" onClick={() => setShowKbBestPracticesModal(false)}>
                Entendi
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Modal Adicionar Categoria na Base de Conhecimento (Admin) */}
      {showKbAddCategoryModal && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900">Adicionar Categoria na Base</h3>
              <button onClick={() => setShowKbAddCategoryModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const trimmed = newKbCategoryName.trim()
                if (isSubmittingCategory || !trimmed) return
                setIsSubmittingCategory(true)
                try {
                  await categoriesApi.create({ name: trimmed }, token || undefined)
                } catch {
                  // fallback
                } finally {
                  setAvailableTags((prev) => Array.from(new Set([...prev, trimmed])))
                  setErrorCategories((prev) => Array.from(new Set([...prev, trimmed])))
                  setNewErrorCat(trimmed)
                  setNewKbCategoryName('')
                  setShowKbAddCategoryModal(false)
                  setIsSubmittingCategory(false)
                  showToast('Categoria adicionada com sucesso!', { type: 'success', subtitle: trimmed })
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nome da Categoria</label>
                <input
                  type="text"
                  required
                  value={newKbCategoryName}
                  onChange={(e) => setNewKbCategoryName(e.target.value)}
                  placeholder="Ex.: DevOps, Segurança, Dados..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setShowKbAddCategoryModal(false)}>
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

      {/* Modal para Visualização em Tela Cheia de Capas e Imagens */}
      <ImageFullscreenModal
        url={coverFullscreenUrl}
        onClose={() => setCoverFullscreenUrl(null)}
      />
    </div>
  )
}
