import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutGrid,
  Layers,
  BookOpen,
  MessageSquare,
  GraduationCap,
  FileCheck,
  Users,
  CheckCircle2,
  Tag,
  User,
  Gift,
  Award,
  Trophy,
  TrendingUp,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'

interface SidebarProps {
  isOpen: boolean
  onToggle: () => void
  mobileOpen?: boolean
  onCloseMobile?: () => void
}

const commonUserNavItems = [
  { path: '/', label: 'Início', icon: 'grid' },
  { path: '/processes', label: 'Processos', icon: 'layers' },
  { path: '/knowledge', label: 'Base de Conhecimento', icon: 'book' },
  { path: '/forum', label: 'Fórum', icon: 'forum' },
  { path: '/training', label: 'Atividades', icon: 'cap' },
  { path: '/ranking', label: 'Ranking Geral', icon: 'trophy' },
  { path: '/nexp', label: 'NexP & Benefícios', icon: 'gift' },
  { path: '/badges', label: 'Emblemas', icon: 'award' },
  { path: '/profile', label: 'Meu Perfil', icon: 'user' },
]

const adminMainNavItems = [
  { path: '/', label: 'Início (Gestão)', icon: 'grid' },
  { path: '/processes', label: 'Processos', icon: 'layers' },
  { path: '/knowledge', label: 'Base de Conhecimento', icon: 'book' },
  { path: '/forum', label: 'Fórum', icon: 'forum' },
  { path: '/training', label: 'Gestão de Atividades', icon: 'cap' },
  { path: '/ranking', label: 'Ranking Geral', icon: 'trophy' },
]

const adminNavItems = [
  { path: '/admin', label: 'Visão Geral', icon: 'grid' },
  { path: '/admin/users', label: 'Painel de Usuários', icon: 'users' },
  { path: '/admin/approvals', label: 'Solicitações', icon: 'check' },
  { path: '/admin/nexp', label: 'Gestão NexP & Loja', icon: 'gift' },
  { path: '/admin/badges', label: 'Gestão de Emblemas', icon: 'award' },
  { path: '/admin/categories', label: 'Categorias', icon: 'tag' },
]

function Icon({ name }: { name: string }) {
  const icons: Record<string, JSX.Element> = {
    grid: <LayoutGrid className="w-5 h-5" />,
    layers: <Layers className="w-5 h-5" />,
    book: <BookOpen className="w-5 h-5" />,
    forum: <MessageSquare className="w-5 h-5" />,
    cap: <GraduationCap className="w-5 h-5" />,
    document: <FileCheck className="w-5 h-5" />,
    users: <Users className="w-5 h-5" />,
    check: <CheckCircle2 className="w-5 h-5" />,
    tag: <Tag className="w-5 h-5" />,
    user: <User className="w-5 h-5" />,
    gift: <Gift className="w-5 h-5" />,
    award: <Award className="w-5 h-5" />,
    trophy: <Trophy className="w-5 h-5" />,
  }
  return icons[name] || null
}

export default function Sidebar({ isOpen, onToggle, mobileOpen = false, onCloseMobile }: SidebarProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const isAdmin = user?.role === 'Admin'
  const isAdminPanel = location.pathname.startsWith('/admin')

  const navItems = isAdminPanel ? adminNavItems : isAdmin ? adminMainNavItems : commonUserNavItems
  const showLabels = isOpen || mobileOpen

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 lg:static lg:z-auto bg-white border-r border-slate-200 transition-all duration-300 flex flex-col h-full ${
          mobileOpen ? 'translate-x-0 w-64 shadow-2xl lg:shadow-none' : '-translate-x-full lg:translate-x-0'
        } ${isOpen ? 'lg:w-64' : 'lg:w-20'}`}
      >
        {/* Logo */}
        <div className="h-16 flex items-center justify-between lg:justify-center px-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5 text-white" />
            </div>
            {showLabels && <span className="font-bold text-xl text-slate-800">NextStep</span>}
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
            aria-label="Fechar menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item, index) => (
            <NavLink
              key={`${item.path}-${item.label}-${index}`}
              to={item.path}
              end={item.path === '/' || item.path === '/admin'}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-blue-600'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              <Icon name={item.icon} />
              {showLabels && <span className="truncate">{item.label}</span>}
            </NavLink>
          ))}

          {/* Divider + Back button when in admin panel */}
          {isAdminPanel && (
            <>
              <div className="pt-4 pb-2">
                <div className="border-t border-slate-200" />
              </div>
              <button
                onClick={() => {
                  onCloseMobile?.()
                  navigate('/')
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <ArrowLeft className="w-5 h-5 shrink-0" />
                {showLabels && <span>Voltar ao Início</span>}
              </button>
            </>
          )}
        </nav>

        {/* Collapse button (Desktop only) */}
        <div className="hidden lg:block p-4 border-t border-slate-200">
          <button
            onClick={onToggle}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm text-slate-500 hover:text-slate-700 hover:bg-slate-50 rounded-lg transition-colors"
          >
            {isOpen ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
            {isOpen && <span>Recolher</span>}
          </button>
        </div>
      </aside>
    </>
  )
}
