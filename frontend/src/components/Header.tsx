import { useState, useEffect, useRef } from 'react'
import { useNavigate, Link, useLocation } from 'react-router-dom'
import { Search, HelpCircle, Zap, Bell, Settings, LogOut, X, Menu } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useUser } from '../contexts/UserContext'
import { processesApi, quizzesApi, forumApi, resolveMediaUrl } from '../services/api'

interface SearchItem {
  id: string
  title: string
  subtitle: string
  type: 'Processo' | 'Atividade' | 'Fórum' | 'Erro Conhecido' | 'Página'
  path: string
}

interface NotificationItem {
  id: string
  title: string
  description: string
  time: string
  read: boolean
  path: string
}

const defaultNotifications: NotificationItem[] = [
  {
    id: 'n1',
    title: 'Novo Processo Homologado',
    description: 'Troca de senha dos clientes Master foi publicado na Central de Processos.',
    time: 'há 2 horas',
    read: false,
    path: '/processes',
  },
  {
    id: 'n2',
    title: 'Solução Validada no Fórum',
    description: 'Rafael Oliveira marcou uma solução oficial sobre latência de webhooks.',
    time: 'há 4 horas',
    read: false,
    path: '/forum',
  },
  {
    id: 'n3',
    title: 'Desafio de IA Disponível',
    description: 'Realize um quiz rápido de Compliance e ganhe +35 XP no Ranking Geral.',
    time: 'hoje',
    read: true,
    path: '/training',
  },
]

interface HeaderProps {
  onOpenPasswordReset?: () => void
  onOpenMobileMenu?: () => void
}

export default function Header({ onOpenPasswordReset, onOpenMobileMenu }: HeaderProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [showSearchDropdown, setShowSearchDropdown] = useState(false)
  const [searchItems, setSearchItems] = useState<SearchItem[]>([])

  const [notifications, setNotifications] = useState<NotificationItem[]>(defaultNotifications)
  const [showNotifications, setShowNotifications] = useState(false)
  const [staticModalTab, setStaticModalTab] = useState<'team' | 'about' | 'devs' | 'help' | null>(null)

  const { user, token, logout } = useAuth()
  const { stats } = useUser()
  const navigate = useNavigate()
  const location = useLocation()

  const searchRef = useRef<HTMLDivElement>(null)
  const notifRef = useRef<HTMLDivElement>(null)

  const isAdmin = user?.role === 'Admin'
  const isAdminPanel = location.pathname.startsWith('/admin')
  const unreadCount = notifications.filter((n) => !n.read).length

  useEffect(() => {
    const baseItems: SearchItem[] = [
      { id: 'p-dash', title: 'Início / Dashboard', subtitle: 'Visão geral e indicadores', type: 'Página', path: '/' },
      { id: 'p-proc', title: 'Central de Processos', subtitle: 'Fluxos operacionais e checklists', type: 'Página', path: '/processes' },
      { id: 'p-know', title: 'Base de Conhecimento', subtitle: 'Estudos de caso, artigos e erros conhecidos', type: 'Página', path: '/knowledge' },
      { id: 'p-forum', title: 'Fórum Colaborativo', subtitle: 'Dúvidas, discussões técnicas e soluções validadas', type: 'Página', path: '/forum' },
      { id: 'p-train', title: 'Atividades', subtitle: 'Quizzes interativos e ranking', type: 'Página', path: '/training' },
      { id: 'p-nexp', title: 'NexP & Loja de Benefícios', subtitle: 'Resgate de prêmios, ranking e emblemas', type: 'Página', path: '/nexp' },
      { id: 'p-prof', title: 'Meu Perfil e Conquistas', subtitle: 'Evolução de carreira, XP e emblemas', type: 'Página', path: '/profile' },
    ]
    setSearchItems(baseItems)

    Promise.allSettled([
      processesApi.getAll(token || undefined),
      quizzesApi.getAll(token || undefined),
      forumApi.getQuestions(token || undefined),
      forumApi.getKnownErrors(token || undefined),
    ]).then(([procRes, quizRes, forumRes, errRes]) => {
      const dynamic: SearchItem[] = [...baseItems]
      if (procRes.status === 'fulfilled' && procRes.value) {
        procRes.value.forEach((p) =>
          dynamic.push({
            id: `proc-${p.id}`,
            title: p.title,
            subtitle: `${p.category} • ${p.subtitle}`,
            type: 'Processo',
            path: '/processes',
          })
        )
      }
      if (quizRes.status === 'fulfilled' && quizRes.value) {
        quizRes.value.forEach((q) =>
          dynamic.push({
            id: `quiz-${q.id}`,
            title: q.title,
            subtitle: `${q.questionsCount} questões • +${q.xpAmount} XP`,
            type: 'Atividade',
            path: '/training',
          })
        )
      }
      if (forumRes.status === 'fulfilled' && forumRes.value) {
        forumRes.value.forEach((q) =>
          dynamic.push({
            id: `forum-${q.id}`,
            title: q.title,
            subtitle: `Fórum • ${q.tag}`,
            type: 'Fórum',
            path: '/forum',
          })
        )
      }
      if (errRes.status === 'fulfilled' && errRes.value) {
        errRes.value.forEach((e) =>
          dynamic.push({
            id: `err-${e.id}`,
            title: e.title,
            subtitle: `Erro Conhecido • ${e.category}`,
            type: 'Erro Conhecido',
            path: '/knowledge',
          })
        )
      }
      setSearchItems(dynamic)

      const dynNotifs: NotificationItem[] = []
      if (user?.mustChangePassword) {
        dynNotifs.push({
          id: 'notif-pwd-reset',
          title: 'Pendência: Redefinir Senha Temporária',
          description: 'Você está usando a senha gerada pelo Admin. Clique aqui para definir sua própria senha pessoal.',
          time: 'urgente',
          read: false,
          path: '/profile?tab=settings',
        })
      }
      if (procRes.status === 'fulfilled' && procRes.value && procRes.value.length > 0) {
        const latestProc = procRes.value[0]
        dynNotifs.push({
          id: `notif-proc-${latestProc.id}`,
          title: 'Processo Homologado',
          description: `${latestProc.title} (${latestProc.category}) está ativo na Central de Processos.`,
          time: 'recente',
          read: false,
          path: '/processes',
        })
      }
      if (forumRes.status === 'fulfilled' && forumRes.value && forumRes.value.length > 0) {
        const latestForum = forumRes.value[0]
        dynNotifs.push({
          id: `notif-forum-${latestForum.id}`,
          title: latestForum.hasBestAnswer ? 'Solução Validada no Fórum' : 'Nova Discussão no Fórum',
          description: `${latestForum.title} (${latestForum.tag})`,
          time: latestForum.time || 'recente',
          read: false,
          path: '/forum',
        })
      }
      if (quizRes.status === 'fulfilled' && quizRes.value && quizRes.value.length > 0) {
        const latestQuiz = quizRes.value[0]
        dynNotifs.push({
          id: `notif-quiz-${latestQuiz.id}`,
          title: 'Atividade Disponível',
          description: `${latestQuiz.title} — ${latestQuiz.questionsCount} questões disponíveis.`,
          time: 'disponível',
          read: true,
          path: '/training',
        })
      }
      if (dynNotifs.length > 0) {
        setNotifications(dynNotifs)
      }
    })
  }, [token, user?.mustChangePassword])

  useEffect(() => {
    const handleBadgeNotif = (e: Event) => {
      const custom = e as CustomEvent<{ id?: string; badgeName?: string; badgeDescription?: string }>
      if (!custom.detail?.badgeName) return
      const newNotif: NotificationItem = {
        id: `notif-badge-${custom.detail.id || Date.now()}`,
        title: `Novo Emblema Atribuído: ${custom.detail.badgeName}`,
        description: custom.detail.badgeDescription || 'Emblema concedido automaticamente pelo Worker de Conquistas.',
        time: 'agora mesmo',
        read: false,
        path: '/profile?tab=badges',
      }
      setNotifications((prev) => [newNotif, ...prev.filter((n) => n.id !== newNotif.id)])
    }
    window.addEventListener('nextstep:badge-notification', handleBadgeNotif)
    return () => window.removeEventListener('nextstep:badge-notification', handleBadgeNotif)
  }, [])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSearchDropdown(false)
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const filteredResults = searchQuery.trim()
    ? searchItems
        .filter(
          (item) =>
            item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            item.subtitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
            item.type.toLowerCase().includes(searchQuery.toLowerCase())
        )
        .slice(0, 7)
    : []

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
  }

  return (
    <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6 relative z-30 shrink-0">
      {/* Mobile Menu Button */}
      <button
        type="button"
        onClick={onOpenMobileMenu}
        className="lg:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg shrink-0"
        aria-label="Abrir menu de navegação"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Global Search */}
      <div className="flex-1 min-w-0 max-w-md" ref={searchRef}>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar..."
            value={searchQuery}
            onFocus={() => setShowSearchDropdown(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setShowSearchDropdown(true)
            }}
            className="w-full pl-9 pr-3 py-2 bg-slate-100 border border-transparent rounded-lg text-sm focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
          />

          {/* Search Results Dropdown */}
          {showSearchDropdown && searchQuery.trim().length > 0 && (
            <div className="absolute left-0 right-0 top-11 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-50">
              {filteredResults.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {filteredResults.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        navigate(item.path)
                        setShowSearchDropdown(false)
                        setSearchQuery('')
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-blue-50/60 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 truncate">{item.title}</p>
                        <p className="text-xs text-slate-500 truncate">{item.subtitle}</p>
                      </div>
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full bg-slate-100 text-slate-600 shrink-0">
                        {item.type}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-center text-sm text-slate-500">
                  Nenhum resultado encontrado para "{searchQuery}".
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Help Menu (Navbar Superior) */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={() => setStaticModalTab('help')}
          title="Central de Ajuda"
          className="p-2 md:px-3 md:py-1.5 text-xs font-medium text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors flex items-center gap-1.5"
        >
          <HelpCircle className="w-4 h-4 text-blue-600" />
          <span className="hidden md:inline">Ajuda</span>
        </button>
      </div>

      {/* Right section */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {/* XP Display -> Only for non-admin users */}
        {!isAdmin && stats && (
          <button
            onClick={() => navigate('/nexp')}
            title="Ir para Loja e Gamificação NexP"
            className="flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1.5 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
          >
            <Zap className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-blue-600 whitespace-nowrap">
              {stats.totalXp} <span className="hidden sm:inline">NexP</span>
            </span>
          </button>
        )}

        {/* Notifications Dropdown -> Only for non-admin users */}
        {!isAdmin && (
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setShowNotifications((prev) => !prev)}
            className="relative p-2 text-slate-400 hover:text-slate-600 transition-colors rounded-lg hover:bg-slate-100"
            title="Notificações"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full"></span>
            )}
          </button>

          {showNotifications && (
            <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-11 sm:w-80 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-50">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
                <span className="text-sm font-bold text-slate-900">Notificações</span>
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="text-xs text-blue-600 hover:underline font-medium"
                  >
                    Marcar lidas
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => {
                      setNotifications((prev) =>
                        prev.map((item) => (item.id === n.id ? { ...item, read: true } : item))
                      )
                      setShowNotifications(false)
                      if (n.id === 'notif-pwd-reset' && onOpenPasswordReset) {
                        onOpenPasswordReset()
                      } else {
                        navigate(n.path)
                      }
                    }}
                    className={`w-full text-left p-3.5 hover:bg-slate-50 transition-colors flex items-start gap-3 ${
                      !n.read ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                        !n.read ? 'bg-blue-600' : 'bg-slate-300'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 truncate">{n.title}</p>
                        <span className="text-[10px] text-slate-400 shrink-0">{n.time}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-snug">{n.description}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        )}

        {/* User Avatar -> Goes to Profile */}
        <button
          onClick={() => navigate('/profile')}
          title="Meu Perfil e Conquistas"
          className="flex items-center gap-2 p-1 rounded-full hover:ring-2 hover:ring-blue-200 transition-all"
        >
          {resolveMediaUrl(user?.photoUrl) ? (
            <img
              src={resolveMediaUrl(user?.photoUrl)}
              alt={user?.fullName || 'Avatar'}
              className="w-8 h-8 rounded-full object-cover border border-slate-200"
            />
          ) : (
            <div className="w-8 h-8 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center text-white text-sm font-medium">
              {user?.fullName?.charAt(0) || 'U'}
            </div>
          )}
        </button>

        {/* Admin Panel Button / Back to Main Panel */}
        {isAdmin && (
          <Link
            to={isAdminPanel ? '/' : '/admin'}
            title={isAdminPanel ? 'Voltar ao Painel' : 'Painel Admin'}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs sm:text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{isAdminPanel ? 'Voltar ao Painel' : 'Painel Admin'}</span>
          </Link>
        )}

        {/* Settings -> Goes to Profile Preferences */}
        <button
          onClick={() => navigate('/profile')}
          title="Preferências e Perfil"
          className="hidden sm:inline-flex p-2 text-slate-400 hover:text-slate-600 transition-colors rounded-lg hover:bg-slate-100"
        >
          <Settings className="w-5 h-5" />
        </button>

        {/* Logout */}
        <button
          onClick={handleLogout}
          className="p-2 text-slate-400 hover:text-red-600 transition-colors rounded-lg hover:bg-red-50"
          title="Sair"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </div>

      {/* Help Modal (Apenas Central de Ajuda) */}
      {staticModalTab && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-blue-600" />
                <span>Central de Ajuda Rápida</span>
              </h3>
              <button
                type="button"
                onClick={() => setStaticModalTab(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
              <ul className="list-disc pl-5 space-y-2 text-xs text-slate-600">
                <li><strong>Central de Processos:</strong> Consulte ou envie novos fluxos operacionais padronizados e execute checklists guiados.</li>
                <li><strong>Base Colaborativa:</strong> Publique Estudos de Caso, Artigos e Erros Comuns com imagens integradas.</li>
                <li><strong>Painel de Atividades:</strong> Realize quizzes e atividades técnicas vinculadas aos conteúdos para fixar o conhecimento.</li>
                <li><strong>Módulo NexP:</strong> Acumule NexPoints com contribuições aprovadas pela Administração e troque por recompensas na loja (máximo de 1 pedido em análise por vez).</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
