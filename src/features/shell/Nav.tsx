import { CalendarDays, Heart, HeartPulse, Lightbulb, Plus, Settings, Sun, Wallet, type LucideIcon } from 'lucide-react'
import { cx } from '../../components/ui'
import { ui, useUi, type Tab } from '../../store/ui'
import { HelpButton, MenuButton, SyncPill } from './TopBar'
import { useIsSolo, usePeople } from '../../store/hooks'

export const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'hoje', label: 'Hoje', icon: Sun },
  { id: 'agenda', label: 'Agenda', icon: CalendarDays },
  { id: 'nos', label: 'Nós', icon: Heart },
  { id: 'rotinas', label: 'Cuidados', icon: HeartPulse },
  { id: 'financas', label: 'Finanças', icon: Wallet },
  { id: 'ideias', label: 'Ideias', icon: Lightbulb },
]

/** Abas visíveis: Ideias some quando a pessoa desliga o módulo (os dados ficam guardados). */
export function useTabs() {
  const { me } = usePeople()
  const ideas = me.enabledModules?.ideas !== false
  return TABS.filter((t) => t.id !== 'ideias' || ideas)
}

export function BottomNav() {
  const isSolo = useIsSolo()
  const tab = useUi((s) => s.tab)
  const tabs = useTabs()
  return (
    <nav aria-label="Navegação principal" className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface lg:hidden">
      <ul className={cx('mx-auto grid max-w-[720px]', tabs.length > 5 ? 'grid-cols-6' : 'grid-cols-5')}>
        {tabs.map((t) => {
          const active = tab === t.id
          return (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => ui.setTab(t.id)}
                aria-current={active ? 'page' : undefined}
                data-testid={`nav-${t.id}`}
                className={cx('press flex min-h-[60px] w-full flex-col items-center justify-center gap-0.5 font-semibold', tabs.length > 5 ? 'text-[11px]' : 'text-[12px]', active ? 'text-action' : 'text-muted')}
              >
                <t.icon size={22} aria-hidden strokeWidth={active ? 2.4 : 2} />
                {isSolo && t.id === 'nos' ? 'Espaço' : t.label}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** Um botão só para anotar qualquer coisa: fica acima da barra de abas, ao alcance do polegar */
export function AddButton() {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 px-4 lg:hidden">
      <div className="mx-auto flex max-w-[688px] justify-end">
        <button
          type="button"
          onClick={() => ui.openSheet('add')}
          data-testid="dock-add"
          className="press btn-primary pointer-events-auto inline-flex min-h-14 items-center gap-2 rounded-full pr-5 pl-4 text-[15px] font-bold shadow-float"
        >
          <Plus size={22} aria-hidden />
          Anotar
        </button>
      </div>
    </div>
  )
}

/** Sidebar do desktop: as duas ações, os lugares e "Você" */
export function Sidebar() {
  const isSolo = useIsSolo()
  const tab = useUi((s) => s.tab)
  const tabs = useTabs()
  return (
    <aside className="sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col gap-5 overflow-y-auto border-r border-line bg-surface px-4 py-5 lg:flex">
      <span className="px-1 text-[22px] font-extrabold tracking-tight text-ink">
        Ampara<span className="text-action">.</span>
      </span>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => ui.openSheet('add')} data-testid="dock-add" className="press btn-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-bold">
          <Plus size={20} aria-hidden />
          Anotar
        </button>
        <HelpButton block />
      </div>
      <nav aria-label="Navegação principal">
        <ul className="flex flex-col gap-1">
          {[...tabs, { id: 'ajustes' as Tab, label: 'Ajustes e atalhos', icon: Settings }].map((t) => {
            const active = tab === t.id
            return (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => ui.setTab(t.id)}
                  aria-current={active ? 'page' : undefined}
                  data-testid={`side-${t.id}`}
                  className={cx(
                    'press flex min-h-12 w-full items-center gap-3 rounded-[14px] px-3 text-[15px] font-semibold',
                    active ? 'bg-selected text-ink' : 'hoverable text-muted',
                  )}
                >
                  <t.icon size={20} aria-hidden className={active ? 'text-action' : ''} />
                  {isSolo && t.id === 'nos' ? 'Espaço' : t.label}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
      <div className="mt-auto flex flex-col gap-2">
        <MenuButton block />
        <SyncPill />
      </div>
    </aside>
  )
}
