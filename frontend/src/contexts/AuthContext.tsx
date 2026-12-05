import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'
import { authApi } from '../services/api'
import { showToast } from '../utils/toast'

function isJwtExpired(jwt: string): boolean {
  try {
    const parts = jwt.split('.')
    if (parts.length !== 3) return true
    const payloadJson = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))
    const payload = JSON.parse(payloadJson)
    if (typeof payload.exp === 'number') {
      return Date.now() >= payload.exp * 1000
    }
    return false
  } catch {
    return true
  }
}

interface User {
  id: string
  fullName: string
  email: string
  role: string
  nexPoints: number
  photoUrl?: string
  mustChangePassword?: boolean
}

interface AuthContextType {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (email: string, password: string, expectedRole?: 'Admin' | 'Common') => Promise<void>
  updateCurrentUser: (partial: Partial<User>) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const TOKEN_KEY = 'nextstep_token'
const USER_KEY = 'nextstep_user'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    setToken(null)
    setUser(null)
  }, [])

  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY)
    const storedUser = localStorage.getItem(USER_KEY)

    if (storedToken && storedUser) {
      if (isJwtExpired(storedToken)) {
        localStorage.removeItem(TOKEN_KEY)
        localStorage.removeItem(USER_KEY)
      } else {
        try {
          setToken(storedToken)
          setUser(JSON.parse(storedUser))
        } catch {
          localStorage.removeItem(TOKEN_KEY)
          localStorage.removeItem(USER_KEY)
        }
      }
    }
    setIsLoading(false)
  }, [])

  // Desconecta automaticamente e redireciona para o login se qualquer requisição autenticada retornar 401
  useEffect(() => {
    const handleUnauthorized = () => {
      const currentRawUser = localStorage.getItem(USER_KEY)
      let targetLogin = '/login'
      try {
        const parsed = currentRawUser ? JSON.parse(currentRawUser) : null
        if (parsed?.role === 'Admin') {
          targetLogin = '/admin/login'
        }
      } catch {
        // default /login
      }

      logout()
      showToast('Sessão expirada ou token inválido', {
        type: 'warning',
        subtitle: 'Você foi desconectado por segurança. Faça login novamente.',
      })

      if (window.location.pathname !== '/login' && window.location.pathname !== '/admin/login') {
        window.location.replace(targetLogin)
      }
    }

    window.addEventListener('nextstep:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('nextstep:unauthorized', handleUnauthorized)
  }, [logout])

  const login = async (email: string, password: string, expectedRole?: 'Admin' | 'Common') => {
    const response = await authApi.login(email, password)
    // Backend may return role as: int (1=Admin, 0=Common), string "Admin"/"Common", or number as string "1"/"0"
    const roleValue = String(response.user.role)
    const isAdmin = roleValue === '1' || roleValue === 'Admin' || roleValue === 'admin'
    const roleString = isAdmin ? 'Admin' : 'Common'

    if (expectedRole === 'Admin' && !isAdmin) {
      throw new Error('Esta área de acesso é exclusiva para Administradores.')
    }
    if (expectedRole === 'Common' && isAdmin) {
      throw new Error('Contas administrativas devem acessar pelo portal de login administrativo.')
    }

    const userData: User = {
      id: response.user.id,
      fullName: response.user.fullName,
      email: response.user.email,
      role: roleString,
      nexPoints: response.user.nexPoints ?? 0,
      photoUrl: response.user.photoUrl,
      mustChangePassword: response.user.mustChangePassword ?? false,
    }

    localStorage.setItem(TOKEN_KEY, response.token)
    localStorage.setItem(USER_KEY, JSON.stringify(userData))

    setToken(response.token)
    setUser(userData)
  }

  const updateCurrentUser = (partial: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return prev
      const updated = { ...prev, ...partial }
      localStorage.setItem(USER_KEY, JSON.stringify(updated))
      return updated
    })
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token && !!user,
        isLoading,
        login,
        updateCurrentUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
