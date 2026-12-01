import { Briefcase, CalendarDays, GraduationCap, Heart, HeartPulse, House, Lightbulb, Palette, ReceiptText, Rocket, Users, Wallet, type LucideIcon } from 'lucide-react'
import type { CareColor, EventKind } from '../domain/types'
import { cx } from './ui'

export const EVENT_ICON: Record<EventKind, LucideIcon> = { COUPLE: Heart, PERSONAL: CalendarDays, HEALTH: HeartPulse, BILL: ReceiptText }

export const AREA_ICON: Record<string, LucideIcon> = {
  trabalho: Briefcase,
  estudos: GraduationCap,
  saude: HeartPulse,
  casa: House,
  dinheiro: Wallet,
  relacoes: Users,
  projetos: Rocket,
  lazer: Palette,
}
export const areaIcon = (key: string): LucideIcon => AREA_ICON[key] ?? Lightbulb

/** Quadradinho colorido com ícone: identifica o tipo da coisa. Decorativo: o texto ao lado diz o mesmo. */
export function IdentityIcon({ color, icon: Icon, size = 'md' }: { color: CareColor; icon: LucideIcon; size?: 'sm' | 'md' }) {
  return (
    <span data-care={color} aria-hidden className={cx('care-icon inline-flex shrink-0 items-center justify-center', size === 'sm' ? 'h-8 w-8 rounded-[10px]' : 'h-10 w-10 rounded-[13px]')}>
      <Icon size={size === 'sm' ? 18 : 22} />
    </span>
  )
}
