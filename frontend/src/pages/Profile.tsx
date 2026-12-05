import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Trophy, Zap, Flame, Crown, CheckCircle2, Clock, RefreshCw } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useUser } from '../contexts/UserContext'
import {
  badgesApi,
  ranksApi,
  caseStudiesApi,
  processesApi,
  storeApi,
  usersApi,
  resolveMediaUrl,
  formatBrazilDateTime,
  Badge as BadgeType,
  LeaderboardEntry,
  Content,
  ProcessDto,
  ProcessReviewDto,
  StoreRedemptionDto,
  UserBadge,
} from '../services/api'
import { useApi } from '../hooks/useApi'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import PasswordInput from '../components/ui/PasswordInput'
import Badge from '../components/ui/Badge'
import ImageUploadField from '../components/ui/ImageUploadField'
import { showToast } from '../utils/toast'
import { BadgeVisual } from './admin/BadgesManagement'

const PREFS_STORAGE_KEY = 'nextstep_user_preferences'

export default function Profile() {
  const [searchParams] = useSearchParams()
  const { user, token, updateCurrentUser, logout } = useAuth()
  const { stats, badges: userBadges, isLoading, checkAndAwardBadges, showBadgeModal } = useUser()
  const navigate = useNavigate()

  const { data: allBadges } = useApi<BadgeType[]>(
    () => badgesApi.getAll(token || undefined),
    [token]
  )

  const { data: leaderboard } = useApi<LeaderboardEntry[]>(
    () => ranksApi.getLeaderboard(token || undefined),
    [token]
  )

  const { data: mySubmissions } = useApi<Content[]>(
    () => caseStudiesApi.getMySubmissions(token || undefined),
    [token]
  )

  const { data: myProcessSubmissions } = useApi<ProcessDto[]>(
    () => processesApi.getMySubmissions(token || undefined),
    [token]
  )

  const { data: myProcessReviews } = useApi<ProcessReviewDto[]>(
    () => processesApi.getMyReviews(token || undefined),
    [token]
  )

  const { data: myStoreRedemptions } = useApi<StoreRedemptionDto[]>(
    () => storeApi.getRedemptions(token || undefined),
    [token]
  )

  const [submissionStatusFilter, setSubmissionStatusFilter] = useState<'All' | 'Pending' | 'Approved' | 'Rejected'>('All')

  const unifiedMySubmissions = [
    ...(mySubmissions || []).map((c) => ({
      id: `content-${c.id}`,
      kind: c.type === 1 ? 'Artigo' : c.type === 2 ? 'Erro Comum' : 'Estudo de Caso',
      title: c.title,
      subtitle: c.subtitle || c.categoryName || 'Base de Conhecimento',
      category: c.categoryName || 'Base de Conhecimento',
      status: (c.status === 1 ? 'Approved' : c.status === 2 ? 'Rejected' : 'Pending') as 'Pending' | 'Approved' | 'Rejected',
      rejectionReason: c.rejectionReason,
      createdAt: c.createdAt,
      targetPath: '/knowledge',
      targetLabel: 'Ver na Base',
    })),
    ...(myProcessSubmissions || []).map((p) => ({
      id: `proc-${p.id}`,
      kind: 'Processo',
      title: p.title,
      subtitle: p.subtitle || 'Central de Processos',
      category: p.category || 'Processos',
      status: (p.rawStatus === 'Approved' ? 'Approved' : p.rawStatus === 'Rejected' ? 'Rejected' : 'Pending') as 'Pending' | 'Approved' | 'Rejected',
      rejectionReason: p.rejectionReason,
      createdAt: p.createdAt || new Date().toISOString(),
      targetPath: '/processes',
      targetLabel: 'Ver Processos',
    })),
    ...(myProcessReviews || []).map((r) => ({
      id: `rev-${r.id}`,
      kind: 'Revisão de Processo',
      title: r.processTitle,
      subtitle: `Revisão concluída (+${r.xpAmount || 25} NexP ao aprovar)`,
      category: r.category || 'Processos',
      status: (r.status === 'Approved' ? 'Approved' : r.status === 'Rejected' ? 'Rejected' : 'Pending') as 'Pending' | 'Approved' | 'Rejected',
      rejectionReason: r.rejectionReason,
      createdAt: r.createdAt,
      targetPath: '/processes',
      targetLabel: 'Ver Processos',
    })),
    ...(myStoreRedemptions || []).map((r) => ({
      id: `store-${r.id}`,
      kind: 'Resgate Loja NexP',
      title: r.productTitle,
      subtitle: `Custo: ${r.cost} NexPoints`,
      category: 'Loja NexP',
      status: r.status,
      rejectionReason: r.rejectionReason,
      createdAt: r.createdAt,
      targetPath: '/nexp',
      targetLabel: 'Ver Loja NexP',
    })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

  const filteredMySubmissions = unifiedMySubmissions.filter((item) =>
    submissionStatusFilter === 'All' ? true : item.status === submissionStatusFilter
  )

  const isAdmin = user?.role === 'Admin'
  const userPosition = leaderboard?.find((entry) => entry.userId === user?.id)?.position
  const [activeTab, setActiveTab] = useState<'overview' | 'badges' | 'submissions' | 'settings'>(
    user?.role === 'Admin' ? 'settings' : 'overview'
  )
  const [badgeFilter, setBadgeFilter] = useState<'all' | 'unlocked' | 'locked'>('all')
  const [badgeRarityFilter, setBadgeRarityFilter] = useState<string>('all')
  const [badgeSearch, setBadgeSearch] = useState('')
  const [isCheckingBadges, setIsCheckingBadges] = useState(false)
  const [badgeCheckMessage, setBadgeCheckMessage] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null)

  const [notifForum, setNotifForum] = useState(true)
  const [notifProcesses, setNotifProcesses] = useState(true)
  const [notifWeeklyReport, setNotifWeeklyReport] = useState(true)
  const [savedSuccess, setSavedSuccess] = useState(false)

  const [editFullName, setEditFullName] = useState(user?.fullName || '')
  const [editEmail, setEditEmail] = useState(user?.email || '')
  const [editPhotoUrl, setEditPhotoUrl] = useState(user?.photoUrl || '')
  const [editPassword, setEditPassword] = useState('')
  const [editConfirmPassword, setEditConfirmPassword] = useState('')
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false)
  const [profileError, setProfileError] = useState('')

  useEffect(() => {
    const tabParam = searchParams.get('tab')
    if (tabParam && ['overview', 'badges', 'submissions', 'settings'].includes(tabParam)) {
      setActiveTab(tabParam as typeof activeTab)
    }
  }, [searchParams])

  useEffect(() => {
    if (user) {
      setEditFullName(user.fullName)
      setEditEmail(user.email)
      setEditPhotoUrl(user.photoUrl || '')
    }
  }, [user])

  useEffect(() => {
    try {
      const stored = localStorage.getItem(PREFS_STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (typeof parsed.notifForum === 'boolean') setNotifForum(parsed.notifForum)
        if (typeof parsed.notifProcesses === 'boolean') setNotifProcesses(parsed.notifProcesses)
        if (typeof parsed.notifWeeklyReport === 'boolean') setNotifWeeklyReport(parsed.notifWeeklyReport)
      }
    } catch {
      // ignore
    }
  }, [])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-slate-500">Carregando seu perfil...</p>
        </div>
      </div>
    )
  }

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault()
    setProfileError('')

    if (
      editPassword.trim() &&
      (editPassword.length < 8 ||
        !/[A-Z]/.test(editPassword) ||
        !/[0-9]/.test(editPassword) ||
        !/[^A-Za-z0-9]/.test(editPassword))
    ) {
      setProfileError(
        'A senha deve ter no mínimo 8 caracteres, uma letra maiúscula, um número e um caractere especial.'
      )
      return
    }

    if (editPassword.trim() && editPassword !== editConfirmPassword) {
      setProfileError('A confirmação da nova senha não confere.')
      return
    }

    setIsUpdatingProfile(true)

    if (!isAdmin) {
      localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ notifForum, notifProcesses, notifWeeklyReport })
      )
    }

    try {
      if (user?.id && editFullName.trim() && editEmail.trim()) {
        const updated = await usersApi.update(
          user.id,
          {
            fullName: editFullName.trim(),
            email: editEmail.trim(),
            photoUrl: editPhotoUrl.trim(),
            password: editPassword.trim() || undefined,
          },
          token || undefined
        )
        updateCurrentUser({
          fullName: updated.fullName,
          email: updated.email,
          photoUrl: updated.photoUrl,
          mustChangePassword: updated.mustChangePassword ?? false,
        })
        setEditPassword('')
        setEditConfirmPassword('')
      }
      setSavedSuccess(true)
      showToast('Perfil atualizado com sucesso!', {
        type: 'success',
        subtitle: 'Suas alterações cadastrais e preferências foram salvas.',
      })
      setTimeout(() => setSavedSuccess(false), 3000)
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Erro ao atualizar perfil')
    } finally {
      setIsUpdatingProfile(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Profile Banner */}
      <Card className="p-6 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white border-0 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            {resolveMediaUrl(user?.photoUrl) ? (
              <img
                src={resolveMediaUrl(user?.photoUrl)}
                alt={user?.fullName || 'Foto de perfil'}
                className="w-20 h-20 rounded-2xl object-cover shadow-md border-2 border-white/20"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center text-white text-3xl font-bold shadow-md border-2 border-white/20">
                {user?.fullName?.charAt(0) || 'U'}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2.5 mb-1">
                <h1 className="text-2xl font-bold text-white">{user?.fullName}</h1>
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-500/30 border border-blue-400/40 text-blue-200">
                  {user?.role === 'Admin' ? 'Administrador' : 'Colaborador'}
                </span>
              </div>
              <p className="text-slate-300 text-sm mb-3">{user?.email}</p>
              {!isAdmin ? (
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-200">
                  <span className="flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-full">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" /> Posição:{' '}
                    <strong>{userPosition ? `#${userPosition}` : '-'}</strong>
                  </span>
                  <span className="flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-full">
                    <Zap className="w-3.5 h-3.5 text-blue-300" /> XP: <strong>{stats?.totalXp || 0}</strong>
                  </span>
                  <span className="flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-full">
                    <Flame className="w-3.5 h-3.5 text-orange-400" /> Ofensiva: <strong>{stats?.currentStreak || 1} dias</strong>
                  </span>
                </div>
              ) : (
                <p className="text-xs text-blue-200">
                  Perfil Administrativo de Gestão — Controle de Usuários, Processos, Loja NexP e Solicitações
                </p>
              )}
            </div>
          </div>

          {!isAdmin && (
            <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 w-full md:w-auto md:min-w-[220px] border border-white/10">
              <div className="flex items-center justify-between text-xs text-slate-200 mb-1">
                <span>Experiência Total</span>
                <span className="font-bold text-amber-300 text-base">{stats?.totalXp || 0} XP</span>
              </div>
              <p className="text-xs text-slate-300">
                Posição atual no ranking:{' '}
                <strong className="text-white">{userPosition ? `${userPosition}º lugar` : 'Sem posição'}</strong>
              </p>
            </div>
          )}
        </div>
      </Card>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(isAdmin
          ? [
              { id: 'settings', label: 'Conta Administrativa & Preferências' },
              { id: 'submissions', label: `Publicações do Admin (${unifiedMySubmissions.length})` },
            ]
          : [
              { id: 'overview', label: 'Visão Geral & Carreira' },
              { id: 'badges', label: `Conquistas (${userBadges.length})` },
              { id: 'submissions', label: `Minhas Submissões (${unifiedMySubmissions.length})` },
              { id: 'settings', label: 'Conta & Preferências' },
            ]
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-5">
              <p className="text-xs font-medium text-slate-500 uppercase">XP Acumulado</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.totalXp || 0}</p>
              <p className="text-xs text-blue-600 mt-1">Experiência total acumulada</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-slate-500 uppercase">Atividades Concluídas</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.activitiesCompleted || 0}</p>
              <p className="text-xs text-green-600 mt-1">Quizzes e desafios finalizados</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-slate-500 uppercase">Emblemas Desbloqueados</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{stats?.badgesEarned || userBadges.length}</p>
              <p className="text-xs text-purple-600 mt-1">De {allBadges?.length || 8} disponíveis</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-slate-500 uppercase">Posição no Ranking</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{userPosition ? `#${userPosition}` : '-'}</p>
              <p className="text-xs text-orange-600 mt-1">Ordenado por XP total</p>
            </Card>
          </div>
        </div>
      )}

      {/* Badges Tab */}
      {activeTab === 'badges' && (() => {
        const RARITY_MAP: Record<number, { label: string; cardClass: string; iconBg: string; pill: string; Icon: typeof Trophy }> = {
          3: { label: 'Lendário',  cardClass: 'bg-amber-50 border-amber-300 shadow-amber-100',   iconBg: 'bg-gradient-to-br from-amber-400 to-yellow-500',  pill: 'bg-amber-100 text-amber-700 border-amber-300',   Icon: Crown },
          2: { label: 'Épico',     cardClass: 'bg-purple-50 border-purple-300 shadow-purple-100', iconBg: 'bg-gradient-to-br from-purple-500 to-indigo-600', pill: 'bg-purple-100 text-purple-700 border-purple-300', Icon: Flame },
          1: { label: 'Raro',      cardClass: 'bg-emerald-50 border-emerald-300',                  iconBg: 'bg-gradient-to-br from-emerald-500 to-teal-500',  pill: 'bg-emerald-100 text-emerald-700 border-emerald-300', Icon: Zap },
          0: { label: 'Comum',     cardClass: 'bg-blue-50 border-blue-200',                        iconBg: 'bg-gradient-to-br from-blue-400 to-indigo-500',   pill: 'bg-blue-100 text-blue-700 border-blue-200',     Icon: Trophy },
        }

        const earnedMap = new Map(userBadges.map(ub => [ub.badgeId, ub]))

        const badgeList = allBadges ?? []

        const filtered = badgeList.filter(badge => {
          const unlocked = earnedMap.has(badge.id)
          if (badgeFilter === 'unlocked' && !unlocked) return false
          if (badgeFilter === 'locked'   &&  unlocked) return false
          if (badgeRarityFilter !== 'all' && String(badge.rarity) !== badgeRarityFilter) return false
          if (badgeSearch && !badge.name.toLowerCase().includes(badgeSearch.toLowerCase()) &&
              !badge.description.toLowerCase().includes(badgeSearch.toLowerCase())) return false
          return true
        })

        const unlockedCount = badgeList.filter(b => earnedMap.has(b.id)).length

        return (
          <Card className="p-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Galeria de Conquistas</h3>
                <p className="text-sm text-slate-500 mt-0.5">
                  {unlockedCount} de {badgeList.length} emblemas desbloqueados
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={isCheckingBadges}
                onClick={async () => {
                  setIsCheckingBadges(true)
                  setBadgeCheckMessage(null)
                  try {
                    const newOnes = await checkAndAwardBadges()
                    if (newOnes.length > 0) {
                      setBadgeCheckMessage({ type: 'success', text: `${newOnes.length} novo(s) emblema(s) desbloqueado(s)!` })
                    } else {
                      setBadgeCheckMessage({ type: 'info', text: 'Nenhum novo emblema desbloqueado por enquanto.' })
                    }
                  } catch {
                    setBadgeCheckMessage({ type: 'error', text: 'Erro ao verificar emblemas.' })
                  } finally {
                    setIsCheckingBadges(false)
                    setTimeout(() => setBadgeCheckMessage(null), 4000)
                  }
                }}
              >
                {isCheckingBadges ? (
                  <>
                    <Clock className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Verificando...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Verificar Conquistas
                  </>
                )}
              </Button>
            </div>

            {/* Check message */}
            {badgeCheckMessage && (
              <div className={`mb-4 px-4 py-2.5 rounded-lg text-sm font-medium border ${
                badgeCheckMessage.type === 'success' ? 'bg-green-50 border-green-200 text-green-800' :
                badgeCheckMessage.type === 'error'   ? 'bg-red-50 border-red-200 text-red-800' :
                'bg-blue-50 border-blue-200 text-blue-800'
              }`}>
                {badgeCheckMessage.text}
              </div>
            )}

            {/* Filters */}
            <div className="flex flex-col sm:flex-row gap-2 mb-5">
              <input
                type="text"
                value={badgeSearch}
                onChange={e => setBadgeSearch(e.target.value)}
                placeholder="Pesquisar emblema..."
                className="flex-1 text-sm px-3 py-1.5 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              <div className="flex gap-1.5 flex-wrap">
                {[
                  { key: 'all',      label: `Todos (${badgeList.length})` },
                  { key: 'unlocked', label: `Desbloqueados (${unlockedCount})` },
                  { key: 'locked',   label: `Bloqueados (${badgeList.length - unlockedCount})` },
                ].map(f => (
                  <button
                    key={f.key}
                    onClick={() => setBadgeFilter(f.key as typeof badgeFilter)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                      badgeFilter === f.key
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <select
                value={badgeRarityFilter}
                onChange={e => setBadgeRarityFilter(e.target.value)}
                className="text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-700 focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">Todas Raridades</option>
                <option value="0">Comum</option>
                <option value="1">Raro</option>
                <option value="2">Épico</option>
                <option value="3">Lendário</option>
              </select>
            </div>

            {/* Grid */}
            {filtered.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-sm">
                Nenhum emblema encontrado com esses filtros.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {filtered.map((badge) => {
                  const rarity    = RARITY_MAP[badge.rarity as number] ?? RARITY_MAP[0]
                  const unlocked  = earnedMap.has(badge.id)
                  const earnedAt  = earnedMap.get(badge.id)?.earnedAt
                  const userBadge = earnedMap.get(badge.id)
                  return (
                    <div
                      key={badge.id}
                      className={`relative p-4 rounded-xl border transition-all shadow-sm ${
                        unlocked
                          ? `${rarity.cardClass} hover:shadow-md cursor-pointer`
                          : 'bg-slate-50 border-slate-200 opacity-55'
                      }`}
                      onClick={() => {
                        if (unlocked && userBadge) {
                          showBadgeModal({
                            id:               userBadge.id,
                            userId:           userBadge.userId,
                            badgeId:          badge.id,
                            badgeName:        badge.name,
                            badgeDescription: badge.description,
                            badgeIconUrl:     badge.iconUrl,
                            badgeRarity:      String(badge.rarity),
                            earnedAt:         userBadge.earnedAt,
                            isDisplayed:      userBadge.isDisplayed,
                          } satisfies UserBadge)
                        }
                      }}
                      title={unlocked ? 'Clique para ver detalhes' : ''}
                    >
                      {/* Rarity pill top-right */}
                      <div className="absolute top-3 right-3">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${rarity.pill}`}>
                          {rarity.label}
                        </span>
                      </div>

                      {/* Icon */}
                      <div className="mb-3">
                        <BadgeVisual badge={badge} unlocked={unlocked} size="md" />
                      </div>

                      {/* Info */}
                      <h4 className={`font-bold text-sm mb-1 ${unlocked ? 'text-slate-900' : 'text-slate-400'}`}>
                        {badge.name}
                      </h4>
                      <p className={`text-xs leading-relaxed mb-2 ${unlocked ? 'text-slate-600' : 'text-slate-400'}`}>
                        {badge.description}
                      </p>

                      {/* Footer */}
                      <div className="text-[10px] text-slate-400 mt-auto">
                        {unlocked && earnedAt ? (
                          <span className="text-green-600 font-semibold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> {new Date(earnedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </span>
                        ) : !unlocked ? (
                          <span>{badge.requiredPoints > 0 ? `Requer ${badge.requiredPoints} XP` : 'Critério especial'}</span>
                        ) : null}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        )
      })()}

      {/* Submissions Tab */}
      {activeTab === 'submissions' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Minhas Submissões e Solicitações</h3>
              <p className="text-sm text-slate-500">
                Acompanhe o status de aprovação dos seus conteúdos, processos, revisões e resgates na Loja NexP.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={submissionStatusFilter}
                onChange={(e) => setSubmissionStatusFilter(e.target.value as typeof submissionStatusFilter)}
                className="px-3 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-700"
              >
                <option value="All">Todos os Status ({unifiedMySubmissions.length})</option>
                <option value="Pending">Em Análise ({unifiedMySubmissions.filter((i) => i.status === 'Pending').length})</option>
                <option value="Approved">Aprovados ({unifiedMySubmissions.filter((i) => i.status === 'Approved').length})</option>
                <option value="Rejected">Reprovados ({unifiedMySubmissions.filter((i) => i.status === 'Rejected').length})</option>
              </select>
              <Button size="sm" onClick={() => navigate('/submit-case')}>
                + Novo Conteúdo
              </Button>
            </div>
          </div>
          {filteredMySubmissions.length > 0 ? (
            filteredMySubmissions.map((sub) => (
              <Card key={sub.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="info">{sub.kind}</Badge>
                    <h4 className="font-bold text-slate-900">{sub.title}</h4>
                    <Badge
                      variant={
                        sub.status === 'Approved' ? 'success' : sub.status === 'Rejected' ? 'error' : 'warning'
                      }
                    >
                      {sub.status === 'Approved' ? 'Aprovado' : sub.status === 'Rejected' ? 'Reprovado' : 'Em Análise'}
                    </Badge>
                  </div>
                  <p className="text-xs text-blue-600 font-medium">{sub.subtitle}</p>
                  <p className="text-xs text-slate-500">
                    Categoria: {sub.category} • Enviado em {formatBrazilDateTime(sub.createdAt)}
                  </p>
                  {sub.status === 'Rejected' && (
                    <div className="mt-1.5 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                      <strong>Motivo da reprovação:</strong>{' '}
                      {sub.rejectionReason || 'Reprovado pela Administração.'}
                    </div>
                  )}
                </div>
                <Button size="sm" variant="outline" onClick={() => navigate(sub.targetPath)}>
                  {sub.targetLabel}
                </Button>
              </Card>
            ))
          ) : (
            <Card className="p-8 text-center">
              <p className="text-slate-600 font-medium">
                {submissionStatusFilter === 'All'
                  ? 'Você ainda não realizou nenhuma submissão.'
                  : 'Nenhuma submissão encontrada com esse status.'}
              </p>
              <Button className="mt-4" onClick={() => navigate('/submit-case')}>
                Submeter Conteúdo na Base
              </Button>
            </Card>
          )}
        </div>
      )}

      {/* Settings Tab */}
      {activeTab === 'settings' && (
        <Card className="p-6 max-w-2xl">
          <h3 className="text-lg font-bold text-slate-900 mb-1">
            {isAdmin ? 'Dados da Conta Administrativa' : 'Dados da Conta e Preferências'}
          </h3>
          <p className="text-sm text-slate-500 mb-6">
            {isAdmin
              ? 'Atualize seus dados cadastrais, foto de perfil e senha de acesso.'
              : 'Atualize seus dados cadastrais e personalize como recebe alertas da plataforma.'}
          </p>

          <form onSubmit={handleSavePreferences} className="space-y-4">
            {profileError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-700">
                {profileError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nome Completo</label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail Corporativo</label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="sm:col-span-2">
                <ImageUploadField
                  label="Foto de Perfil"
                  value={editPhotoUrl}
                  onChange={setEditPhotoUrl}
                  uploadLabel="Fazer Upload de Foto"
                  emptyText="Nenhuma foto de perfil enviada"
                  shape="circle"
                />
              </div>
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    {user?.mustChangePassword
                      ? 'Nova Senha Pessoal (Obrigatório — substitua a senha gerada pelo Admin) *'
                      : 'Nova Senha (opcional — mín. 8 chars, 1 maiúscula, 1 número e 1 especial)'}
                  </label>
                  {user?.mustChangePassword && (
                    <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded-full">
                      Pendência Ativa
                    </span>
                  )}
                </div>
                <PasswordInput
                  minLength={8}
                  required={Boolean(user?.mustChangePassword)}
                  placeholder="Digite uma nova senha (mín. 8 caracteres) diferente da temporária"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:border-blue-500 ${
                    user?.mustChangePassword ? 'border-amber-400 bg-amber-50/30' : 'border-slate-200'
                  }`}
                />
              </div>
              {editPassword.trim() && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Confirmar Nova Senha *
                  </label>
                  <PasswordInput
                    minLength={8}
                    required
                    placeholder="Repita a nova senha"
                    value={editConfirmPassword}
                    onChange={(e) => setEditConfirmPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}
            </div>
            {!isAdmin && (
              <>
                <label className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200 cursor-pointer">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Alertas do Fórum e Erros Conhecidos</p>
                    <p className="text-xs text-slate-500">Notificar quando uma dúvida minha receber resposta ou solução validada</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifForum}
                    onChange={(e) => setNotifForum(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                  />
                </label>

                <label className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200 cursor-pointer">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Atualizações na Central de Processos</p>
                    <p className="text-xs text-slate-500">Receber avisos quando processos operacionais forem homologados ou revisados</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifProcesses}
                    onChange={(e) => setNotifProcesses(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                  />
                </label>

                <label className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200 cursor-pointer">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Resumo Semanal de Evolução (XP & Ranking)</p>
                    <p className="text-xs text-slate-500">Receber resumo de desempenho e posição no ranking corporativo</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifWeeklyReport}
                    onChange={(e) => setNotifWeeklyReport(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                  />
                </label>
              </>
            )}

            {savedSuccess && (
              <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-xs font-medium text-green-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
                <span>Alterações salvas com sucesso!</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <Button type="button" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50" onClick={logout}>
                Encerrar Sessão
              </Button>
              <Button type="submit" disabled={isUpdatingProfile}>
                {isUpdatingProfile ? 'Salvando...' : 'Salvar Alterações'}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  )
}
