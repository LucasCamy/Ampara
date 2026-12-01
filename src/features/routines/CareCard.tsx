import {
  Bed, Cat, Check, Dog, Droplet, Dumbbell, GlassWater, Heart, Minus, Moon, Pill, Repeat, Shirt, ShowerHead, Sprout, Sun, Trash2, Utensils,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { cx } from '../../components/ui'
import { careLook, doneRatio, recentDays, type CareDay, type DayMark } from '../../domain/care'
import { parseDateKey, toDateKey } from '../../domain/dates'
import type { CareIcon, Medication, TimeKey } from '../../domain/types'
import { useNow } from '../../store/clock'
import { useData } from '../../store/data'

export const CARE_ICON_MAP: Record<CareIcon, LucideIcon> = {
  pill: Pill, drop: Droplet, glass: GlassWater, heart: Heart, sun: Sun, moon: Moon, bed: Bed, shower: ShowerHead,
  utensils: Utensils, dumbbell: Dumbbell, shirt: Shirt, trash: Trash2, sprout: Sprout, cat: Cat, dog: Dog, repeat: Repeat,
}

/** Duas colunas no celular, três quando sobra largura. Os cartões ficam sempre no mesmo lugar. */
export function CareGrid({ children }: { children: ReactNode }) {
  return <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">{children}</ul>
}

/**
 * Cartão de um item de Cuidados: cor e ícone para reconhecer, preenchido quando feito.
 * O estado continua dito por ícone + texto (children) e pelo traço (className com ledger-*).
 */
export function CareCard({
  med,
  time,
  state,
  action,
  className,
  testId,
  children,
}: {
  med: Medication
  time: string
  /** estado da dose de hoje; 'OFF' = hoje não é dia */
  state: string
  /** botão do canto (editar, mais opções) */
  action?: ReactNode
  className?: string
  testId: string
  children: ReactNode
}) {
  const meds = useData((s) => s.meds)
  const look = careLook(med, Object.values(meds))
  const Icon = CARE_ICON_MAP[look.icon]
  return (
    <li className={cx('care-card flex min-w-0 flex-col gap-2 p-3', className)} data-testid={testId} data-med={med.name} data-care={look.color} data-state={state} data-filled={state === 'TAKEN' ? true : undefined}>
      <div className="flex items-center gap-2">
        <span className="care-icon inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]">
          <Icon size={22} aria-hidden />
        </span>
        <span className="care-text font-data mr-auto text-[15px] font-semibold text-ink">{time}</span>
        {action ? <div className="care-text -mr-2 shrink-0">{action}</div> : null}
      </div>
      {children}
    </li>
  )
}

const MARK_TEXT: Record<DayMark, string> = { done: 'feito', skipped: 'pulado', open: 'sem registro', off: 'não era dia' }
const INITIAL = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

function Dot({ mark }: { mark: DayMark }) {
  if (mark === 'off') return <span aria-hidden className="my-[5px] h-[5px] w-[5px] rounded-full bg-current opacity-40" />
  return (
    <span
      aria-hidden
      className={cx(
        'flex aspect-square w-full max-w-[15px] items-center justify-center rounded-full border-[1.5px] border-current',
        mark === 'open' && 'border-dashed opacity-60',
      )}
    >
      {mark === 'done' ? <Check size={10} strokeWidth={4} /> : mark === 'skipped' ? <Minus size={10} strokeWidth={4} /> : null}
    </span>
  )
}

/** Os últimos 7 dias. Não é sequência: um dia sem registro não zera nada. */
export function WeekDots({ med, times }: { med: Medication; times: TimeKey[] }) {
  const logs = useData((s) => s.medLogs)
  const today = toDateKey(useNow())
  const days: CareDay[] = recentDays(logs, med, today, times)
  const { done, total } = doneRatio(days)
  const summary = total ? `${done} de ${total} ${total === 1 ? 'dia' : 'dias'}` : 'Começa hoje'
  const spoken = days.map((d) => `${d.date.slice(8, 10)}/${d.date.slice(5, 7)} ${MARK_TEXT[d.mark]}`).join(', ')
  return (
    <div className="care-soft text-muted" data-testid="care-week">
      <div role="img" aria-label={`Últimos 7 dias: ${spoken}`} className="grid grid-cols-7 gap-0.5">
        {days.map((d) => (
          <span key={d.date} className="flex flex-col items-center gap-0.5">
            <span className={cx('text-[10px] leading-none font-bold', d.date === today && 'underline decoration-2 underline-offset-2')}>
              {INITIAL[parseDateKey(d.date).getDay()]}
            </span>
            <Dot mark={d.mark} />
          </span>
        ))}
      </div>
      <p className="font-data mt-1 text-[12px]">{summary}</p>
    </div>
  )
}

export function WeekLegend() {
  return (
    <ul aria-label="Como ler os últimos 7 dias" className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
      {(['done', 'open', 'skipped', 'off'] as DayMark[]).map((m) => (
        <li key={m} className="flex items-center gap-1.5">
          <span className="flex w-[15px] justify-center">
            <Dot mark={m} />
          </span>
          {MARK_TEXT[m]}
        </li>
      ))}
    </ul>
  )
}
