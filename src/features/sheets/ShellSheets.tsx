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
      className={cx('press flex min-h-16 w-full items-center gap-3 rounded-[20px] px-4 text-left', primary ? 'btn-primary min-h-[72px]' : 'hoverable bg-subtle text-ink')}
    >
      <Icon size={22} aria-hidden className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-extrabold">{label}</span>
        {hint ? <span className={cx('block font-sans text-[14px]', !primary && 'text-muted')}>{hint}</span> : null}
      </span>
      <ChevronRight size={18} aria-hidden className="shrink-0" />
    </button>
  )
}

const ADD: { kind: SheetKind; testId: string; label: string; hint: string; icon: LucideIcon; room: string }[] = [
  { kind: 'task', testId: 'dock-task', label: 'Tarefa', hint: 'Algo para fazer', icon: ListPlus, room: 'agora' },
  { kind: 'expense', testId: 'dock-expense', label: 'Gasto', hint: 'Dinheiro que saiu', icon: ReceiptText, room: 'nos' },
  { kind: 'event', testId: 'dock-event', label: 'Compromisso', hint: 'Com dia e hora', icon: CalendarPlus, room: 'agora' },
  { kind: 'med', testId: 'dock-med', label: 'Remédio', hint: 'Confirmar a dose', icon: CircleCheck, room: 'eu' },
]

/** "Anotar": a pergunta é uma só; falar ou escrever solto vem primeiro, o app descobre onde guardar */
export function AddSheet() {
  return (
    <div className="flex flex-col gap-4 pt-1 pb-2">
      <Row icon={Mic} label="Falar ou escrever solto" hint="O app entende onde guardar" testId="quick-capture" primary onClick={() => ui.openSheet('quickCapture')} />
      <p className="font-display text-[15px] font-bold text-muted">Ou escolha o que é</p>
      <ul className="grid grid-cols-2 gap-2">
        {ADD.map((a) => (
          <li key={a.kind} data-room={a.room}>
            <button
              type="button"
              onClick={() => ui.openSheet(a.kind)}
              data-testid={a.testId}
              className="press hoverable flex min-h-[104px] w-full flex-col items-start justify-between gap-2 rounded-[20px] bg-subtle p-4 text-left text-ink"
            >
              <span className="room-fill inline-flex h-10 w-10 items-center justify-center rounded-full">
                <a.icon size={20} aria-hidden className="room-mark" />
              </span>
              <span>
                <span className="block text-[17px] font-extrabold">{a.label}</span>
                <span className="block font-sans text-[14px] text-muted">{a.hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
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
