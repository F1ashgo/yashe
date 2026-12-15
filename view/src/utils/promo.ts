export interface PromoCodeItem {
  id: number
  code: string
  label: string | null
  discount: number | null
  amount: number | null
  maxUses: number | null
  usedCount: number
  validFrom: string | null
  validUntil: string | null
  isPublic: number
  status: number
  createdAt?: string
  updatedAt?: string
}

export type MemberPromoStatus =
  | 'AVAILABLE'
  | 'USED'
  | 'EXPIRED'
  | 'UPCOMING'
  | 'EXHAUSTED'
  | 'DISABLED'

export interface MemberPromoItem extends PromoCodeItem {
  memberStatus: MemberPromoStatus
  usedBySamePhone: boolean
  redemptionId: number | null
  usedAt: string | null
  note: string | null
}

export interface PromoRedemptionItem {
  id: number
  userId: number
  userName: string
  userEmail: string
  userPhone: string | null
  promoId: number
  promoCode: string
  promoLabel: string | null
  discount: number | null
  amount: number | null
  status: 'USED' | 'REVOKED'
  note: string | null
  usedAt: string
  redeemedBy: number | null
  redeemedByName: string | null
  revokedAt: string | null
  revokedBy: number | null
  revokedByName: string | null
  revokeReason: string | null
}

export function formatPromoBenefit(discount: number | null, amount: number | null): string {
  if (discount !== null && discount !== undefined) {
    const fold = Number((discount * 10).toFixed(2))
    return `${fold} 折`
  }
  if (amount !== null && amount !== undefined) {
    const formatted = Number(amount).toLocaleString('zh-CN', { maximumFractionDigits: 2 })
    return `减 ¥${formatted}`
  }
  return '专属优惠'
}

export function formatPromoValidity(validFrom: string | null, validUntil: string | null): string {
  if (validFrom && validUntil) return `${validFrom} 至 ${validUntil}`
  if (validFrom) return `${validFrom} 起生效`
  if (validUntil) return `有效期至 ${validUntil}`
  return '长期有效'
}

export function getMemberPromoStatusLabel(status: MemberPromoStatus, usedBySamePhone = false): string {
  switch (status) {
    case 'AVAILABLE':
      return '可使用'
    case 'USED':
      return usedBySamePhone ? '同手机号已使用' : '已使用'
    case 'EXPIRED':
      return '已过期'
    case 'UPCOMING':
      return '未生效'
    case 'EXHAUSTED':
      return '已领完'
    case 'DISABLED':
      return '已停用'
    default:
      return status
  }
}
