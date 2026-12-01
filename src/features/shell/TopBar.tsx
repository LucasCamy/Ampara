import { BatteryFull, BatteryLow, BatteryMedium, Cloud, CloudOff, LifeBuoy, Moon, RefreshCw, SquareX, Sun, type LucideIcon } from 'lucide-react'
import { cx, Segmented } from '../../components/ui'
import type { EnergyLevel } from '../../domain/types'
import { setEnergy } from '../../store/actions'
import { useIsSolo, usePeople } from '../../store/hooks'
import { ui, useUi } from '../../store/ui'
import { retryLocalSave, switchPerson, useLocalSaveStatus } from '../../auth/session'
import { useSync } from '../../sync/engine'
import { firstName } from '../../domain/format'

export const ENERGY: Record<EnergyLevel, { icon: LucideIcon; short: string; label: string; partner: string }> = {
  FULL: { icon: BatteryFull, short: '100%', label: '100% Cheia', partner: 'bateria cheia' },
  MEDIUM: { icon: BatteryMedium, short: '50%', label: '50% Média', partner: 'bateria média' },
  OVERLOAD: { icon: BatteryLow, short: '10%', label: '10% Sobrecarga', partner: 'modo sobrecarga' },
}

export function BatterySelector() {
  const { me } = usePeople()
  return (
    <Segmented<EnergyLevel>
      label="Bateria mental"
      value={me.energy}
      onChange={setEnergy}
      size="sm"
      fill
      options={(['FULL', 'MEDIUM', 'OVERLOAD'] as EnergyLevel[]).map((v) => ({
        value: v,
        icon: ENERGY[v].icon,
        label: ENERGY[v].short,
        testId: `energy-${v}`,
      }))}
    />
  )
}

/** quiet: em dia, vira só o ícone (a barra de cima fala apenas quando há algo a saber) */
export function SyncPill({ quiet = false }: { quiet?: boolean }) {
  const { online, syncing, pending, forced } = useSync()
  const localSave = useLocalSaveStatus()
  const state = localSave === 'error' ? 'error' : !online ? 'offline' : syncing || pending > 0 || localSave === 'saving' ? 'syncing' : 'ok'
  const Icon = state === 'error' ? SquareX : localSave === 'saving' ? RefreshCw : state === 'offline' ? CloudOff : state === 'syncing' ? RefreshCw : Cloud
  const text = state === 'error' ? 'Não salvo' : localSave === 'saving' ? 'Salvando' : state === 'offline' ? `Offline${pending ? ` · ${pending}` : ''}` : state === 'syncing' ? `Enviando ${pending}` : 'Sincronizado'
  const full =
    state === 'error' ? 'Não foi possível salvar no aparelho' : localSave === 'saving' ? 'Salvando no aparelho' : state === 'offline'
      ? `Modo offline, salvo no aparelho, ${pending} na fila`
      : state === 'syncing'
        ? `Sincronizando ${pending} alterações`
        : 'Sincronizado'
  // na barra de cima, estados normais (em dia, enviando) ficam só no ícone; problema aparece por escrito
  const iconOnly = quiet && (state === 'ok' || state === 'syncing')
  return (
    <button
      type="button"
      onClick={() => state === 'error' ? retryLocalSave() : ui.setForcedOffline(!forced)}
      data-testid="sync-pill"
      data-state={state}
      data-local-save={localSave}
      aria-label={`${full}. Tocar para ${state === 'error' ? 'tentar salvar de novo' : forced ? 'voltar a sincronizar' : 'simular modo offline'}`}
      title={state === 'error' ? 'Tentar salvar de novo' : forced ? 'Voltar a sincronizar' : 'Simular modo offline'}
      className={cx(
        'press inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 overflow-hidden rounded-full border px-2.5 text-[12px] font-semibold whitespace-nowrap',
        state === 'error' ? 'border-err bg-err-soft text-err' : state === 'offline' ? 'border-dashed border-warn bg-warn-soft text-warn' : state === 'syncing' ? 'border-dashed border-line-strong text-muted' : quiet ? 'border-transparent text-muted' : 'border-line text-muted',
      )}
    >
      <Icon size={15} aria-hidden className="shrink-0" />
      <span className={cx('font-data truncate', iconOnly && 'sr-only')}>{text}</span>
    </button>
  )
}

/** Tema nas telas de entrada (no app, o tema mora no menu "Você") */
export function ThemeToggle() {
  const theme = useUi((s) => s.theme)
  return (
    <button
      type="button"
      onClick={() => ui.setTheme(theme === 'dark' ? 'light' : 'dark')}
      aria-label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}
      data-testid="theme-toggle"
      className="press hoverable inline-flex h-11 w-11 items-center justify-center rounded-full text-ink"
    >
      {theme === 'dark' ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
    </button>
  )
}

/** Trocar de pessoa fecha o menu e pede a senha. Primeiro nome: nomes longos não cabem lado a lado */
export function PerspectiveSwitch() {
  const { profiles, viewer } = usePeople()
  return (
    <Segmented
      label="Perspectiva: quem está usando o app"
      value={viewer}
      onChange={(v) => {
        if (v === viewer) return
        ui.closeSheet()
        void switchPerson(v)
      }}
      size="sm"
      fill
      options={(['A', 'B'] as const).map((id) => ({
        value: id,
        label: firstName(profiles[id].displayName),
        testId: `viewer-${id}`,
        ariaLabel: viewer === id ? `Usando como ${profiles[id].displayName}` : `Entrar como ${profiles[id].displayName} (pede a senha)`,
      }))}
    />
  )
}

/** Pedir apoio sempre à vista, em um toque */
export function HelpButton({ block = false }: { block?: boolean }) {
  const isSolo = useIsSolo()
  return (
    <button
      type="button"
      onClick={() => ui.openSheet('sos')}
      aria-label={isSolo ? 'Travei' : 'Pedir ajuda'}
      data-testid="dock-sos"
      className={cx('press inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-err-soft px-3 text-[14px] font-bold text-err', block ? 'min-h-12 w-full' : 'min-h-11')}
    >
      <LifeBuoy size={18} aria-hidden />
      {isSolo ? 'Travei' : 'Ajuda'}
    </button>
  )
}

/** "Você": um lugar só para pessoa, bateria, ajustes, tema e bloqueio. O ícone mostra a bateria de agora. */
export function MenuButton({ block = false }: { block?: boolean }) {
  const { me } = usePeople()
  const E = ENERGY[me.energy]
  return (
    <button
      type="button"
      onClick={() => ui.openSheet('menu')}
      aria-label={`Menu de ${me.displayName}, bateria ${E.label}`}
      aria-haspopup="dialog"
      data-testid="menu-open"
      className={cx(
        'press hoverable inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-full border border-line px-3 text-[14px] font-bold',
        block && 'min-h-12 w-full',
        me.energy === 'OVERLOAD' ? 'text-err' : 'text-ink',
      )}
    >
      <E.icon size={20} aria-hidden className="shrink-0" />
      <span className="max-w-[9ch] truncate">{firstName(me.displayName)}</span>
    </button>
  )
}

/** Barra de cima (celular e tablet): marca, estado do salvamento, ajuda e "Você" */
export function TopBar() {
  return (
    <header className="safe-top sticky top-0 z-30 border-b border-line bg-bg lg:hidden">
      <div className="mx-auto flex max-w-[720px] items-center gap-1.5 px-4 py-2">
        <span className="mr-auto min-w-0 truncate text-[19px] font-extrabold tracking-tight text-ink">
          Ampara<span className="text-action">.</span>
        </span>
        <SyncPill quiet />
        <HelpButton />
        <MenuButton />
      </div>
    </header>
  )
}
