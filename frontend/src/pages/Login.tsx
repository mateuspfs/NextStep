import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { authApi } from '../services/api'
import Button from '../components/ui/Button'

export default function Login() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [infoMessage, setInfoMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [showForgotModal, setShowForgotModal] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotError, setForgotError] = useState('')
  const [isSendingForgot, setIsSendingForgot] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setIsLoading(true)

    try {
      await login(email, password)
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao fazer login')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-4">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
              </svg>
            </div>
            <span className="text-2xl font-bold text-slate-900">NextStep</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Bem-vindo de volta!</h1>
          <p className="text-slate-600 mt-1">Entre para continuar sua jornada de aprendizado</p>
        </div>

        {/* Form */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">E-mail</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                required
                className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Senha</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center justify-between text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="rounded border-slate-300" />
                <span className="text-slate-600">Lembrar de mim</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setForgotEmail(email)
                  setShowForgotModal(true)
                }}
                className="text-blue-600 hover:underline font-medium"
              >
                Esqueceu a senha?
              </button>
            </div>

            {infoMessage && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800">
                {infoMessage}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? 'Entrando...' : 'Entrar'}
            </Button>
          </form>

          <div className="mt-6 text-center text-xs text-slate-500">
            O acesso é corporativo e exclusivo para colaboradores cadastrados pela Administração.
          </div>
        </div>

        {/* Demo credentials */}
        <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm">
          <p className="font-medium text-blue-900 mb-1">Credenciais de teste:</p>
          <p className="text-blue-700">Admin: luis@nextstep.com / Admin123!</p>
          <p className="text-blue-700">Usuário: ana@nextstep.com / User123!</p>
        </div>
      </div>

      {/* Modal Esqueci a Senha */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900">Recuperação de Senha</h3>
              <button
                type="button"
                onClick={() => {
                  setShowForgotModal(false)
                  setForgotError('')
                }}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Informe seu e-mail corporativo abaixo. Uma solicitação de senha temporária será registrada para a Administração gerar sua nova senha.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (isSendingForgot) return
                setForgotError('')
                setIsSendingForgot(true)
                try {
                  const res = await authApi.forgotPassword(forgotEmail.trim())
                  setShowForgotModal(false)
                  setInfoMessage(
                    res.message ||
                      `Solicitação de redefinição registrada para ${forgotEmail.trim()}. Um Administrador gerará sua nova senha temporária.`
                  )
                } catch (err) {
                  setForgotError(
                    err instanceof Error ? err.message : 'Erro ao solicitar redefinição de senha.'
                  )
                } finally {
                  setIsSendingForgot(false)
                }
              }}
              className="space-y-4"
            >
              {forgotError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {forgotError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail Corporativo</label>
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="colaborador@nextstep.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600">
                <strong>Regras de Senha Padrão NextStep:</strong> Mínimo de 8 caracteres, contendo ao menos 1 letra maiúscula, 1 número e 1 caractere especial.
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowForgotModal(false)
                    setForgotError('')
                  }}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isSendingForgot}>
                  {isSendingForgot ? 'Enviando...' : 'Solicitar Redefinição'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
