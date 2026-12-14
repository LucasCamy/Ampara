import { Plus } from 'lucide-react'
import { useEffect } from 'react'
import { cx } from '../../components/ui'
import { ui, useUi, type Tab } from '../../store/ui'
import { HelpButton, MenuButton, SyncPill } from './TopBar'
import { useIsSolo, usePeople } from '../../store/hooks'
import { ROOMS, roomOf, type Room, type RoomId } from './rooms'

/** Salas visíveis: Cabeça some quando a pessoa desliga as Ideias (os dados ficam guardados). */
export function useRooms(): Room[] {
  const { me } = usePeople()
  const ideas = me.enabledModules?.ideas !== false
  return ROOMS.filter((r) => r.id !== 'cabeca' || ideas)
}

/** No modo solo, "Nós" vira "Espaço" (é o espaço da própria pessoa) */
function useRoomLabel() {
  const isSolo = useIsSolo()
  return (room: Room) => (isSolo && room.id === 'nos' ? 'Espaço' : room.label)
}

function useTabLabel() {
  const isSolo = useIsSolo()
  return (tab: Tab, label: string) => (isSolo && tab === 'nos' ? 'Espaço' : label)
}

/** Última tela aberta em cada sala: voltar à sala devolve a pessoa para onde estava */
const lastTab = new Map<RoomId, Tab>()

function openRoom(room: Room, current: Tab) {
  if (roomOf(current).id === room.id) return
  ui.setTab(lastTab.get(room.id) ?? room.tabs[0]!.id)
}

/** Barra de baixo do celular: quatro salas e, no meio, o botão de capturar */
export function BottomNav() {
  const tab = useUi((s) => s.tab)
  const rooms = useRooms()
  const label = useRoomLabel()
  const active = roomOf(tab).id
  useEffect(() => {
    lastTab.set(roomOf(tab).id, tab)
  }, [tab])
  const half = Math.ceil(rooms.length / 2)
  const item = (r: Room) => {
    const on = active === r.id
    return (
      <li key={r.id} data-room={r.id} className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => openRoom(r, tab)}
          aria-current={on ? 'page' : undefined}
          data-testid={`room-${r.id}`}
          className={cx('press flex min-h-16 w-full flex-col items-center justify-center gap-1 text-[13px] font-bold', on ? 'text-ink' : 'text-muted')}
        >
          <span className={cx('inline-flex h-8 w-14 items-center justify-center rounded-full', on && 'room-fill')}>
            <r.icon size={22} aria-hidden strokeWidth={on ? 2.4 : 2} className={on ? 'room-mark' : undefined} />
          </span>
          {label(r)}
        </button>
      </li>
    )
  }
  return (
    <nav aria-label="Navegação principal" className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface lg:hidden">
      <ul className="mx-auto flex max-w-[720px] items-center px-2 pt-1.5 pb-1">
        {rooms.slice(0, half).map(item)}
        <li className="flex shrink-0 justify-center px-1">
          <button
            type="button"
            onClick={() => ui.openSheet('add')}
            data-testid="dock-add"
            aria-label="Anotar"
            title="Anotar"
            className="press btn-primary inline-flex h-14 w-16 items-center justify-center rounded-[22px] shadow-float"
          >
            <Plus size={28} aria-hidden strokeWidth={2.4} />
          </button>
        </li>
        {rooms.slice(half).map(item)}
      </ul>
    </nav>
  )
}

/**
 * Seletor das telas dentro da sala (celular e tablet). Uma sala com uma tela só não mostra seletor.
 * Também mostra, em cima, o nome da sala com a cor dela: a pessoa sempre sabe onde está.
 */
export function RoomTabs() {
  const tab = useUi((s) => s.tab)
  const room = roomOf(tab)
  const label = useTabLabel()
  const roomLabel = useRoomLabel()
  return (
    <div data-room={room.id} className="mb-4 flex min-h-11 items-center gap-3 lg:hidden" data-testid="room-tabs">
      <p className="font-display room-mark inline-flex shrink-0 items-center gap-2 text-[14px] font-extrabold tracking-[0.06em] uppercase">
        <span aria-hidden className="room-dot h-2.5 w-2.5 rounded-full" />
        {roomLabel(room)}
      </p>
      {room.tabs.length > 1 ? (
        <div role="tablist" aria-label={`Telas da sala ${roomLabel(room)}`} className="ml-auto flex gap-1 rounded-full bg-subtle p-1">
          {room.tabs.map((t) => {
            const on = t.id === tab
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => ui.setTab(t.id)}
                data-testid={`nav-${t.id}`}
                className={cx('press inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-bold whitespace-nowrap', on ? 'bg-segment-active text-ink shadow-card' : 'text-muted')}
              >
                <t.icon size={17} aria-hidden className={on ? 'room-mark' : undefined} />
                {label(t.id, t.label)}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

/** Barra lateral do computador: capturar, pedir ajuda e as salas com suas telas */
export function Sidebar() {
  const tab = useUi((s) => s.tab)
  const rooms = useRooms()
  const roomLabel = useRoomLabel()
  const label = useTabLabel()
  const activeRoom = roomOf(tab).id
  return (
    <aside className="sticky top-0 hidden h-dvh w-[272px] shrink-0 flex-col gap-5 overflow-y-auto bg-surface px-4 py-6 lg:flex">
      <span className="font-display px-2 text-[24px] font-extrabold tracking-[-0.01em] text-ink">
        Ampara<span className="text-action">.</span>
      </span>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => ui.openSheet('add')} data-testid="dock-add" className="press btn-primary flex min-h-14 w-full items-center justify-center gap-2 rounded-[20px] text-[16px] font-bold">
          <Plus size={22} aria-hidden />
          Anotar
        </button>
        <HelpButton block />
      </div>
      <nav aria-label="Navegação principal" className="flex flex-col gap-4">
        {rooms.map((r) => (
          <div key={r.id} data-room={r.id}>
            <p className={cx('font-display mb-1 flex items-center gap-2 px-2 text-[13px] font-extrabold tracking-[0.06em] uppercase', activeRoom === r.id ? 'room-mark' : 'text-muted')}>
              <span aria-hidden className="room-dot h-2 w-2 rounded-full" />
              {roomLabel(r)}
            </p>
            <ul className="flex flex-col gap-1">
              {r.tabs.map((t) => {
                const on = tab === t.id
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => ui.setTab(t.id)}
                      aria-current={on ? 'page' : undefined}
                      data-testid={`side-${t.id}`}
                      className={cx('press flex min-h-12 w-full items-center gap-3 rounded-[16px] px-3 text-[16px] font-bold', on ? 'room-fill text-ink' : 'hoverable text-muted')}
                    >
                      <t.icon size={20} aria-hidden className={on ? 'room-mark' : ''} />
                      {label(t.id, t.label)}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-2">
        <MenuButton block />
        <SyncPill />
      </div>
    </aside>
  )
}
