import { useNavigate } from 'react-router-dom'
import { Users, GraduationCap, CheckCircle2, Tag } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { usersApi, caseStudiesApi, quizzesApi, categoriesApi, healthApi } from '../services/api'
import { useApi } from '../hooks/useApi'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import Badge from '../components/ui/Badge'

export default function AdminPanel() {
  const { token } = useAuth()
  const navigate = useNavigate()

  const { data: users } = useApi(() => usersApi.getAll(token || undefined), [token])
  const { data: pendingCases } = useApi(() => caseStudiesApi.getPending(token || undefined), [token])
  const { data: quizzes } = useApi(() => quizzesApi.getAll(token || undefined), [token])
  const { data: categories } = useApi(() => categoriesApi.getAll(token || undefined), [token])
  const { data: health } = useApi(() => healthApi.check(), [token])

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-slate-500 uppercase tracking-wide mb-1">Governança e Controle</p>
        <h1 className="text-3xl font-bold text-slate-900">Visão Geral Administrativa</h1>
        <p className="text-slate-600 mt-1">
          Acompanhe indicadores da plataforma, gerencie colaboradores, aprove conteúdos e publique treinamentos.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 cursor-pointer hover:border-blue-300 transition-all" onClick={() => navigate('/admin/users')}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">Colaboradores</span>
            <Badge variant="info">Ativos</Badge>
          </div>
          <p className="text-3xl font-bold text-slate-900">{users?.length ?? 5}</p>
          <p className="text-xs text-blue-600 mt-1">Gerenciar acessos e perfis →</p>
        </Card>

        <Card className="p-5 cursor-pointer hover:border-blue-300 transition-all" onClick={() => navigate('/admin/approvals')}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">Fila de Aprovação</span>
            <Badge variant={(pendingCases?.length ?? 0) > 0 ? 'warning' : 'success'}>
              {(pendingCases?.length ?? 0) > 0 ? 'Ação Necessária' : 'Em Dia'}
            </Badge>
          </div>
          <p className="text-3xl font-bold text-slate-900">{pendingCases?.length ?? 0}</p>
          <p className="text-xs text-amber-600 mt-1">Estudos de caso pendentes →</p>
        </Card>

        <Card className="p-5 cursor-pointer hover:border-blue-300 transition-all" onClick={() => navigate('/training')}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">Atividades</span>
            <Badge variant="success">Catálogo</Badge>
          </div>
          <p className="text-3xl font-bold text-slate-900">{quizzes?.length ?? 0}</p>
          <p className="text-xs text-green-600 mt-1">Criar ou gerenciar atividades →</p>
        </Card>

        <Card className="p-5 cursor-pointer hover:border-blue-300 transition-all" onClick={() => navigate('/admin/categories')}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">Categorias</span>
            <Badge variant="default">Taxonomia</Badge>
          </div>
          <p className="text-3xl font-bold text-slate-900">{categories?.length ?? 5}</p>
          <p className="text-xs text-slate-600 mt-1">Organizar áreas e tags →</p>
        </Card>
      </div>

      {/* Quick Actions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <h3 className="text-lg font-bold text-slate-900">Ações Rápidas de Gestão</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Button variant="outline" className="justify-start gap-2" onClick={() => navigate('/admin/users')}>
              <Users className="w-4 h-4 text-blue-600" /> Cadastrar Usuário
            </Button>
            <Button variant="outline" className="justify-start gap-2" onClick={() => navigate('/training')}>
              <GraduationCap className="w-4 h-4 text-indigo-600" /> Nova Atividade
            </Button>
            <Button variant="outline" className="justify-start gap-2" onClick={() => navigate('/admin/approvals')}>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Revisar Solicitações
            </Button>
            <Button variant="outline" className="justify-start gap-2" onClick={() => navigate('/admin/categories')}>
              <Tag className="w-4 h-4 text-amber-600" /> Gerenciar Categorias
            </Button>
          </div>
        </Card>

        <Card className="p-6 space-y-3">
          <h3 className="text-lg font-bold text-slate-900">Status do Ecossistema NextStep</h3>
          <div className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between p-2.5 bg-green-50 border border-green-200 rounded-lg">
              <span className="text-green-900 font-medium">Banco de Dados RDS MySQL</span>
              <Badge variant={health?.databaseConnected === false ? 'error' : 'success'}>
                {health?.databaseConnected === false ? 'Indisponível' : 'Conectado'}
              </Badge>
            </div>
            <div className="flex items-center justify-between p-2.5 bg-blue-50 border border-blue-200 rounded-lg">
              <span className="text-blue-900 font-medium">Central de Processos & Fórum</span>
              <Badge variant="info">Sincronizado</Badge>
            </div>
            <div className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-slate-700 font-medium">
                Gamificação ({health?.usersCount ?? users?.length ?? 5} contas registradas)
              </span>
              <Badge variant="success">Ativo</Badge>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
