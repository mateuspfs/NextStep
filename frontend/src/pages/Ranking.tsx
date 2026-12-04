import { useState, useEffect } from 'react'
import { Trophy, Medal, Search, Zap, Crown } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useUser } from '../contexts/UserContext'
import { ranksApi, resolveMediaUrl, LeaderboardEntry } from '../services/api'
import Card from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'

export default function Ranking() {
  const { user, token } = useAuth()
  const { stats } = useUser()
  const isAdmin = user?.role === 'Admin'

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const ITEMS_PER_PAGE = 15

  useEffect(() => {
    let mounted = true
    setLoading(true)
    ranksApi
      .getLeaderboard(token || undefined)
      .then((data) => {
        if (mounted && Array.isArray(data)) {
          setLeaderboard(data)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [token])

  const userEntry = leaderboard.find((e) => e.userId === user?.id)

  const filtered = leaderboard.filter((entry) => {
    if (!searchQuery.trim()) return true
    return entry.userName.toLowerCase().includes(searchQuery.toLowerCase())
  })

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE))
  const safePage = Math.min(page, totalPages)
  const paginated = filtered.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE)

  return (
    <div className="space-y-6">
      {/* Banner Header */}
      <Card className="p-6 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white border-0 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-200 text-xs font-semibold mb-2">
              <Crown className="w-3.5 h-3.5" /> Classificação Geral por XP
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Ranking Geral Corporativo</h1>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Acompanhe o pódio e a classificação completa dos colaboradores ordenada pela quantidade total de XP acumulada na plataforma.
            </p>
          </div>

          {!isAdmin && (
            <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/15 min-w-[210px]">
              <p className="text-xs text-slate-300 mb-1">Sua Posição Atual</p>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-2xl font-extrabold text-amber-300">
                  {userEntry?.position ? `#${userEntry.position}` : '-'}
                </span>
                <span className="text-sm font-bold text-blue-200 inline-flex items-center gap-1">
                  <Zap className="w-4 h-4 text-amber-300" /> {stats?.totalXp ?? userEntry?.totalXp ?? 0} XP
                </span>
              </div>
            </div>
          )}
        </div>
      </Card>

      {loading ? (
        <Card className="p-12 text-center text-slate-500">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm">Carregando ranking geral...</p>
        </Card>
      ) : (
        <>
          {/* Pódio Top 3 */}
          {leaderboard.length >= 3 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {leaderboard.slice(0, 3).map((entry, idx) => {
                const labels = ['1º Lugar', '2º Lugar', '3º Lugar']
                const medalColors = ['text-amber-500', 'text-slate-400', 'text-orange-600']
                const borders = [
                  'border-amber-300 bg-gradient-to-b from-amber-50 to-white',
                  'border-slate-300 bg-gradient-to-b from-slate-50 to-white',
                  'border-orange-300 bg-gradient-to-b from-orange-50/70 to-white',
                ]
                return (
                  <Card key={entry.userId} className={`p-5 border-2 ${borders[idx]} text-center shadow-sm`}>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 inline-flex items-center gap-1.5">
                      <Medal className={`w-4 h-4 ${medalColors[idx]}`} /> {labels[idx]}
                    </span>
                    <div className="my-3 flex justify-center">
                      {resolveMediaUrl(entry.userPhotoUrl) ? (
                        <img
                          src={resolveMediaUrl(entry.userPhotoUrl)}
                          alt={entry.userName}
                          className="w-14 h-14 rounded-full object-cover border-2 border-white shadow"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-bold flex items-center justify-center text-xl shadow">
                          {entry.userName.charAt(0)}
                        </div>
                      )}
                    </div>
                    <h3 className="font-bold text-slate-900 text-base truncate">{entry.userName}</h3>
                    <p className="text-lg font-extrabold text-blue-600 mt-1">{entry.totalXp} XP</p>
                  </Card>
                )
              })}
            </div>
          )}

          {/* Tabela Completa com Busca e Paginação */}
          <Card className="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                <h2 className="text-lg font-bold text-slate-900">Classificação Completa ({filtered.length})</h2>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setPage(1)
                  }}
                  placeholder="Buscar colaborador no ranking..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {paginated.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Nenhum colaborador encontrado para a busca informada.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                    <tr>
                      <th className="py-3 px-4 w-24">Posição</th>
                      <th className="py-3 px-4">Colaborador</th>
                      <th className="py-3 px-4 text-right">XP Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {paginated.map((entry, idx) => {
                      const pos = entry.position || (safePage - 1) * ITEMS_PER_PAGE + idx + 1
                      const isMe = !isAdmin && entry.userId === user?.id
                      return (
                        <tr key={entry.userId} className={isMe ? 'bg-blue-50/70 font-semibold' : 'hover:bg-slate-50'}>
                          <td className="py-3 px-4 font-extrabold text-slate-700">
                            <span
                              className={
                                pos === 1
                                  ? 'text-amber-500'
                                  : pos === 2
                                  ? 'text-slate-400'
                                  : pos === 3
                                  ? 'text-orange-600'
                                  : 'text-slate-600'
                              }
                            >
                              #{pos}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              {resolveMediaUrl(entry.userPhotoUrl) ? (
                                <img
                                  src={resolveMediaUrl(entry.userPhotoUrl)}
                                  alt={entry.userName}
                                  className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs shrink-0">
                                  {entry.userName.charAt(0)}
                                </div>
                              )}
                              <span className="text-slate-900">{entry.userName}</span>
                              {isMe && <Badge variant="info">Você</Badge>}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-blue-600">{entry.totalXp} XP</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500">
                  Página {safePage} de {totalPages} ({filtered.length} colaboradores)
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)}>
                    Anterior
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Próxima
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
