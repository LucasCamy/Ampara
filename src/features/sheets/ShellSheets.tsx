import { CalendarPlus, ChevronRight, CircleCheck, ListPlus, Lock, Mic, Moon, ReceiptText, Settings, Sun, type LucideIcon } from 'lucide-react'
import { cx } from '../../components/ui'
import { lock } from '../../auth/session'
import { useIsSolo } from '../../store/hooks'
import { ui, useUi, type SheetKind } from '../../store/ui'
import { BatterySelector, PerspectiveSwitch } from '../shell/TopBar'

function Row({ icon: Icon, label, hint, onClick, testId, primary }: { icon: LucideIcon; label: string; hint?: string; onClick: () => void; testId: string; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className={cx('press flex min-h-16 w-full items-center gap-3 rounded-[18px] border px-4 text-left', primary ? 'btn-primary border-transparent' : 'hoverable border-line text-ink')}
    >
      <Icon size={22} aria-hidden className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold">{label}</span>
        {hint ? <span className={cx('block text-[13px]', !primary && 'text-muted')}>{hint}</span> : null}
      </span>
      <ChevronRight size={18} aria-hidden className="shrink-0" />
    </button>
  )
}

const ADD: { kind: SheetKind; testId: string; label: string; hint: string; icon: LucideIcon }[] = [
  { kind: 'task', testId: 'dock-task', label: 'Tarefa', hint: 'Algo para fazer', icon: ListPlus },
  { kind: 'expense', testId: 'dock-expense', label: 'Gasto', hint: 'Dinheiro que saiu', icon: ReceiptText },
  { kind: 'event', testId: 'dock-event', label: 'Compromisso', hint: 'Com dia e hora', icon: CalendarPlus },
  { kind: 'med', testId: 'dock-med', label: 'Remédio', hint: 'Confirmar a dose', icon: CircleCheck },
  { kind: 'quickCapture', testId: 'quick-capture', label: 'Falar ou escrever solto', hint: 'O app entende onde guardar', icon: Mic },
]

/** "Anotar": uma pergunta e poucas respostas grandes */
export function AddSheet() {
  return (
    <ul className="flex flex-col gap-2 pt-1 pb-2">
      {ADD.map((a, i) => (
        <li key={a.kind}>
          <Row icon={a.icon} label={a.label} hint={a.hint} testId={a.testId} primary={i === 0} onClick={() => ui.openSheet(a.kind)} />
        </li>
      ))}
    </ul>
  )
}

/** "Você": o que antes ficava espalhado no topo de todas as telas */
export function MenuSheet() {
  const isSolo = useIsSolo()
  const theme = useUi((s) => s.theme)
  return (
    <div className="flex flex-col gap-5 pt-1 pb-2">
      {!isSolo ? (
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-muted">Quem está usando (trocar pede a senha)</p>
          <PerspectiveSwitch />
        </div>
      ) : null}
      <div>
        <p className="mb-1.5 text-[13px] font-semibold text-muted">Minha bateria mental agora</p>
        <BatterySelector />
      </div>
      <div className="flex flex-col gap-2">
        <Row
          icon={Settings}
          label="Ajustes e atalhos"
          testId="topbar-settings"
          onClick={() => {
            ui.closeSheet()
            ui.setTab('ajustes')
          }}
        />
        <Row icon={theme === 'dark' ? Sun : Moon} label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'} testId="theme-toggle" onClick={() => ui.setTheme(theme === 'dark' ? 'light' : 'dark')} />
        <Row
          icon={Lock}
          label="Bloquear o Ampara"
          testId="lock"
          onClick={() => {
            ui.closeSheet()
            void lock()
          }}
        />
      </div>
    </div>
  )
}
