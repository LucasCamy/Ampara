import { Check, ChevronDown, Plus, Trash2, X } from 'lucide-react'
import { useId, useState } from 'react'
import { PickerInput, QuickChips } from '../../components/pickers'
import { Button, cx, FieldError } from '../../components/ui'
import { CARE_COLORS, CARE_ICONS, careLook } from '../../domain/care'
import { MAX_TIMES, type LookInput } from '../../domain/catalog'
import type { CareColor, CareIcon, MedicationKind } from '../../domain/types'
import { useData } from '../../store/data'
import { CARE_ICON_MAP } from '../routines/CareCard'
import { TIME_SHORTCUTS } from '../../domain/dates'

/**
 * Um ou mais horários (HH:MM). Cada campo tem alvo de 56px; remover e adicionar têm 48px.
 * Os atalhos valem para o último horário em que a pessoa tocou (ou o último da lista).
 */
export function TimesField({
  label = 'Horários',
  times,
  onChange,
  error,
  testId,
}: {
  label?: string
  times: string[]
  onChange: (times: string[]) => void
  error?: string
  testId: string
}) {
  const id = useId()
  const [active, setActive] = useState<number | null>(null)
  const target = active !== null && active < times.length ? active : times.length - 1
  const setAt = (i: number, v: string) => onChange(times.map((x, j) => (j === i ? v : x)))
  const next = () => {
    const last = times[times.length - 1] ?? '08:00'
    const h = (Number(last.slice(0, 2)) + 4) % 24
    return `${String(h).padStart(2, '0')}:${last.slice(3, 5) || '00'}`
  }
  return (
    <fieldset className="min-w-0" aria-describedby={error ? `${id}-err` : undefined}>
      <legend className="mb-2 text-[14px] font-semibold text-ink">{times.length > 1 ? label : 'Horário'}</legend>
      <ul className="flex flex-col gap-2">
        {times.map((t, i) => (
          <li key={i} className="flex items-center gap-2">
            <PickerInput
              type="time"
              value={t}
              ariaLabel={times.length > 1 ? `Horário ${i + 1}` : 'Horário'}
              invalid={!!error}
              testId={`${testId}-${i}`}
              onFocus={() => setActive(i)}
              onChange={(v) => setAt(i, v)}
              className="w-full flex-1"
            />
            {times.length > 1 ? (
              <button
                type="button"
                onClick={() => {
                  onChange(times.filter((_, j) => j !== i))
                  setActive(null)
                }}
                aria-label={`Remover o horário ${t || i + 1}`}
                className="press hoverable inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-muted"
              >
                <X size={18} aria-hidden />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <QuickChips
        label={times.length > 1 ? `Horários sugeridos para o horário ${target + 1}` : 'Horários sugeridos'}
        value={times[target] ?? ''}
        onPick={(v) => setAt(target, v)}
        items={TIME_SHORTCUTS.map((v) => ({ value: v, label: v }))}
        testId={`${testId}-shortcuts`}
      />
      {times.length < MAX_TIMES ? (
        <Button size="sm" variant="quiet" icon={Plus} className="mt-1 w-full" onClick={() => onChange([...times, next()])} data-testid={`${testId}-add`}>
          Outro horário
        </Button>
      ) : null}
      {error ? <FieldError id={`${id}-err`}>{error}</FieldError> : null}
    </fieldset>
  )
}

/**
 * Cor e ícone do cartão. Recolhido: sem escolher, o app usa o automático (mostrado como marcado).
 * `id` vazio (item novo) ainda não define a cor automática, então nenhuma aparece marcada.
 */
export function LookField({ id, name, kind, value, onChange }: { id?: string; name: string; kind: MedicationKind; value: LookInput; onChange: (v: LookInput) => void }) {
  const meds = useData((s) => s.meds)
  const prev = id ? meds[id] : undefined
  const auto = careLook({ id: id ?? '', name, kind, ownerId: prev?.ownerId ?? null }, Object.values(meds))
  const color = value.color ?? (id ? auto.color : null)
  const icon = value.icon ?? auto.icon
  const Current = CARE_ICON_MAP[icon]
  return (
    <details className="group rounded-[20px] bg-subtle" data-testid="care-look">
      <summary className="press flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 text-[15px] font-semibold text-ink">
        <span data-care={color ?? undefined} className="care-icon inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-surface">
          <Current size={22} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">Cor e ícone do cartão</span>
        <ChevronDown size={18} aria-hidden className="shrink-0 text-muted group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-4 px-4 pb-4">
        <div role="radiogroup" aria-label="Cor do cartão" className="grid grid-cols-6 gap-1">
          {(Object.keys(CARE_COLORS) as CareColor[]).map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={CARE_COLORS[c]}
              title={CARE_COLORS[c]}
              onClick={() => onChange({ ...value, color: c })}
              data-care={c}
              data-testid={`care-color-${c}`}
              className={cx('press care-swatch flex min-h-12 items-center justify-center rounded-[14px] border-2', color === c ? 'border-ink' : 'border-transparent')}
            >
              {color === c ? <Check size={20} strokeWidth={3} aria-hidden /> : null}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label="Ícone do cartão" className="grid grid-cols-4 gap-1 min-[400px]:grid-cols-6">
          {(Object.keys(CARE_ICONS) as CareIcon[]).map((k) => {
            const Icon = CARE_ICON_MAP[k]
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={icon === k}
                aria-label={CARE_ICONS[k]}
                title={CARE_ICONS[k]}
                onClick={() => onChange({ ...value, icon: k })}
                data-testid={`care-icon-${k}`}
                className={cx('press flex min-h-12 items-center justify-center rounded-[14px] border-2 bg-surface text-ink', icon === k ? 'border-ink' : 'border-transparent')}
              >
                <Icon size={22} aria-hidden />
              </button>
            )
          })}
        </div>
      </div>
    </details>
  )
}

/** Excluir dentro da gaveta de edição: acontece na hora e o Toast oferece Desfazer */
export function DeleteButton({ label, onClick, testId }: { label: string; onClick: () => void; testId: string }) {
  return (
    <div className="border-t border-line pt-4">
      <Button variant="secondary" icon={Trash2} className="w-full border-err text-err sm:w-auto" onClick={onClick} data-testid={testId}>
        {label}
      </Button>
    </div>
  )
}
