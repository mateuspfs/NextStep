import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShieldCheck, X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { authApi } from '../services/api'
import Button from '../components/ui/Button'

export default function AdminLogin() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [infoMessage, setInfoMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const [showRecoveryModal, setShowRecoveryModal] = useState(false)
  const [recoveryEmail, setRecoveryEmail] = useState('')
  const [recoveryKey, setRecoveryKey] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [recoveryError, setRecoveryError] = useState('')
  const [isRecovering, setIsRecovering] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setIsLoading(true)

    try {
      await login(email, password, 'Admin')
      navigate('/admin')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao autenticar administrador')
    } finally {
      setIsLoading(false)
    }
  }

  const handleAdminRecovery = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isRecovering) return
    setRecoveryError('')

    if (
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword) ||
      !/[^A-Za-z0-9]/.test(newPassword)
    ) {
      setRecoveryError(
        'A nova senha deve ter no mínimo 8 caracteres, 1 letra maiúscula, 1 número e 1 caractere especial.'
      )
      return
    }
    if (newPassword !== confirmPassword) {
      setRecoveryError('A confirmação da nova senha não confere.')
      return
    }

    setIsRecovering(true)
    try {
      const res = await authApi.adminRecovery({
        email: recoveryEmail.trim(),
        recoveryKey: recoveryKey.trim(),
        newPassword,
      })
      setShowRecoveryModal(false)
      setRecoveryKey('')
      setNewPassword('')
      setConfirmPassword('')
      setInfoMessage(res.message || 'Senha redefinida com sucesso! Você já pode fazer login.')
    } catch (err) {
      setRecoveryError(err instanceof Error ? err.message : 'Não foi possível redefinir a senha.')
    } finally {
      setIsRecovering(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-4">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center shadow-lg shadow-blue-600/30">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <span className="text-2xl font-bold text-white">NextStep Admin</span>
          </div>
          <h1 className="text-2xl font-bold text-white">Acesso Administrativo</h1>
          <p className="text-slate-400 mt-1 text-sm">
            Área restrita para gestão da plataforma corporativa
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-2xl p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">E-mail Administrativo</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@empresa.com"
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

            <div className="flex items-center justify-end text-sm">
              <button
                type="button"
                onClick={() => {
                  setRecoveryEmail(email)
                  setRecoveryError('')
                  setShowRecoveryModal(true)
                }}
                className="text-blue-600 hover:underline font-medium"
              >
                Esqueceu a senha?
              </button>
            </div>

            {infoMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                {infoMessage}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? 'Entrando...' : 'Entrar no Painel Admin'}
            </Button>
          </form>

          <div className="mt-6 text-center text-xs text-slate-500">
            Acesso monitorado e exclusivo para administradores autorizados.
          </div>
        </div>
      </div>

      {/* Modal de Recuperação Administrativa */}
      {showRecoveryModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900">Recuperação de Acesso</h3>
              <button
                type="button"
                onClick={() => {
                  setShowRecoveryModal(false)
                  setRecoveryError('')
                }}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Informe o e-mail administrativo, a chave de segurança e defina uma nova senha para recuperar o acesso.
            </p>

            <form onSubmit={handleAdminRecovery} className="space-y-3">
              {recoveryError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {recoveryError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail Administrativo</label>
                <input
                  type="email"
                  required
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  placeholder="admin@empresa.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Chave de Segurança *</label>
                <input
                  type="password"
                  required
                  value={recoveryKey}
                  onChange={(e) => setRecoveryKey(e.target.value)}
                  placeholder="Digite a chave de segurança"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nova Senha *</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mín. 8 caracteres"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Confirmar Senha *</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita a senha"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600">
                A senha deve conter no mínimo 8 caracteres, 1 letra maiúscula, 1 número e 1 caractere especial.
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowRecoveryModal(false)
                    setRecoveryError('')
                  }}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isRecovering}>
                  {isRecovering ? 'Redefinindo...' : 'Redefinir Senha'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
