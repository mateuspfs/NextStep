// Shared storage & helpers for NexP Gamification, Redemptions, Product Categories, Likes/Dislikes, and Admin Dashboard Customization

export interface NexPProduct {
  id: string
  title: string
  description: string
  cost: number
  imageUrl: string
  category: string
  stock: number
}

export interface NexPRedemption {
  id: string
  productId: string
  productTitle: string
  productDescription: string
  productImageUrl: string
  cost: number
  userId: string
  userName: string
  userEmail: string
  userPhoto?: string
  userPoints: number
  status: 'Pending' | 'Approved' | 'Rejected'
  rejectionReason?: string
  createdAt: string
}

const PRODUCTS_KEY = 'nextstep_nexp_products_v1'
const PRODUCT_CATEGORIES_KEY = 'nextstep_nexp_product_categories_v1'
const REDEMPTIONS_KEY = 'nextstep_nexp_redemptions_v1'
const LIKES_KEY = 'nextstep_item_votes_v1'
const DASHBOARD_CONFIG_KEY = 'nextstep_dashboard_config_v1'
const ACTIVITY_INSIGHTS_KEY = 'nextstep_activity_insights_v1'

export const defaultProductCategories: string[] = [
  'Kits & Vestuário',
  'Tecnologia',
  'Educação',
  'Experiências',
  'Benefícios',
]

export const defaultNexPProducts: NexPProduct[] = [
  {
    id: 'prod-1',
    title: 'Kit Onboarding Premium NextStep',
    description: 'Mochila executiva impermeável, caderno inteligente e garrafa térmica inox com gravação a laser.',
    cost: 800,
    imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=600&q=80',
    category: 'Kits & Vestuário',
    stock: 15,
  },
  {
    id: 'prod-2',
    title: 'Headset Bluetooth Noise Cancelling',
    description: 'Fone supra-auricular sem fio com cancelamento ativo de ruído para máxima concentração no trabalho.',
    cost: 2200,
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=600&q=80',
    category: 'Tecnologia',
    stock: 5,
  },
  {
    id: 'prod-3',
    title: 'Vale-Curso / Certificação Técnica',
    description: 'subsídio integral para certificação oficial AWS, Microsoft Azure ou curso de especialização à sua escolha.',
    cost: 1500,
    imageUrl: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=600&q=80',
    category: 'Educação',
    stock: 20,
  },
  {
    id: 'prod-4',
    title: 'Day-Off de Aniversário Estendido',
    description: 'Um dia extra de folga remunerada para aproveitar com a família (mediante alinhamento com a liderança).',
    cost: 3000,
    imageUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80',
    category: 'Experiências',
    stock: 10,
  },
  {
    id: 'prod-5',
    title: 'Vale Gastronômico / Gift Card R$ 150',
    description: 'Crédito digital para utilização em aplicativos de delivery, cafeterias parceiras ou livrarias.',
    cost: 1000,
    imageUrl: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80',
    category: 'Experiências',
    stock: 25,
  },
]

export function getNexPProducts(): NexPProduct[] {
  try {
    const raw = localStorage.getItem(PRODUCTS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch {
    // ignore
  }
  localStorage.setItem(PRODUCTS_KEY, JSON.stringify(defaultNexPProducts))
  return defaultNexPProducts
}

export function saveNexPProducts(products: NexPProduct[]): void {
  localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products))
}

export function getNexPRedemptions(): NexPRedemption[] {
  try {
    const raw = localStorage.getItem(REDEMPTIONS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // ignore
  }
  return []
}

export function saveNexPRedemptions(redemptions: NexPRedemption[]): void {
  localStorage.setItem(REDEMPTIONS_KEY, JSON.stringify(redemptions))
}

export function getProductCategories(): string[] {
  try {
    const raw = localStorage.getItem(PRODUCT_CATEGORIES_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch {
    // ignore
  }
  localStorage.setItem(PRODUCT_CATEGORIES_KEY, JSON.stringify(defaultProductCategories))
  return defaultProductCategories
}

export function saveProductCategories(categories: string[]): void {
  localStorage.setItem(PRODUCT_CATEGORIES_KEY, JSON.stringify(categories))
}

// Likes & Dislikes system for Processes and Knowledge Base items
export interface ItemVoteData {
  likes: number
  dislikes: number
  userVote?: 'like' | 'dislike' | null
}

export function getAllItemVotes(): Record<string, ItemVoteData> {
  try {
    const raw = localStorage.getItem(LIKES_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    // ignore
  }
  return {}
}

export function getItemVote(itemId: string, defaultLikes = 0, defaultDislikes = 0): ItemVoteData {
  const all = getAllItemVotes()
  if (all[itemId]) return all[itemId]
  return {
    likes: defaultLikes,
    dislikes: defaultDislikes,
    userVote: null,
  }
}

export function toggleItemVote(itemId: string, type: 'like' | 'dislike'): ItemVoteData {
  const all = getAllItemVotes()
  const current = getItemVote(itemId)
  let { likes, dislikes, userVote } = current

  if (userVote === type) {
    if (type === 'like') likes = Math.max(0, likes - 1)
    else dislikes = Math.max(0, dislikes - 1)
    userVote = null
  } else {
    if (userVote === 'like') likes = Math.max(0, likes - 1)
    if (userVote === 'dislike') dislikes = Math.max(0, dislikes - 1)
    if (type === 'like') likes += 1
    else dislikes += 1
    userVote = type
  }

  const updated: ItemVoteData = { likes, dislikes, userVote }
  all[itemId] = updated
  localStorage.setItem(LIKES_KEY, JSON.stringify(all))
  return updated
}

// Dashboard configuration for Admin (featured process & top 5 processes)
export interface DashboardConfig {
  featuredProcessId?: string
  mainProcessIds?: string[]
}

export function getDashboardConfig(): DashboardConfig {
  try {
    const raw = localStorage.getItem(DASHBOARD_CONFIG_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    // ignore
  }
  return {}
}

export function saveDashboardConfig(config: DashboardConfig): void {
  localStorage.setItem(DASHBOARD_CONFIG_KEY, JSON.stringify(config))
}

// Activity Insights saved by Admin via AI
export interface SavedActivityInsight {
  id: string
  activityTitle: string
  userId?: string
  targetUserIds?: string[]
  userName?: string
  modality?: string
  category?: string
  level?: number
  insightText: string
  wrongQuestionsSummary: string[]
  wrongQaItems?: { question: string; correctAnswer: string }[]
  createdAt: string
}

export function getSavedActivityInsights(): SavedActivityInsight[] {
  try {
    const raw = localStorage.getItem(ACTIVITY_INSIGHTS_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    // ignore
  }
  return [
    {
      id: 'insight-default-1',
      activityTitle: 'Validação de Metadados, SEO e Segurança',
      userName: 'Equipe Geral',
      insightText:
        'Análise de IA identificou que 42% dos colaboradores confundem a ordem de aplicação de tags canônicas e isolamento de credenciais em incidentes LGPD. Recomenda-se reforço prático com atividade focada nesses dois tópicos.',
      wrongQuestionsSummary: [
        'Qual é o primeiro passo obrigatório ao identificar vazamento de credencial?',
        'Como configurar corretamente a tag canonical em artigos duplicados?',
      ],
      createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
  ]
}

export function saveActivityInsight(insight: SavedActivityInsight): SavedActivityInsight[] {
  const current = getSavedActivityInsights()
  const updated = [insight, ...current]
  localStorage.setItem(ACTIVITY_INSIGHTS_KEY, JSON.stringify(updated))
  return updated
}

export function deleteActivityInsight(id: string): SavedActivityInsight[] {
  const current = getSavedActivityInsights()
  const updated = current.filter((i) => i.id !== id)
  localStorage.setItem(ACTIVITY_INSIGHTS_KEY, JSON.stringify(updated))
  return updated
}
