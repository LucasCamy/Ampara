import { CalendarDays, Heart, HeartPulse, Lightbulb, Settings, Sun, User, Wallet, type LucideIcon } from 'lucide-react'
import type { Tab } from '../../store/ui'

/**
 * Quatro salas no lugar de oito abas (docs/10-redesign-visual.md). Cada sala junta telas que já existiam;
 * a aba (`Tab`) continua sendo o endereço de cada tela (links, atalhos e notificações não mudam).
 */
export type RoomId = 'agora' | 'nos' | 'cabeca' | 'eu'

export interface Room {
  id: RoomId
  label: string
  icon: LucideIcon
  /** telas da sala, na ordem do seletor; a primeira é a porta de entrada */
  tabs: { id: Tab; label: string; icon: LucideIcon }[]
}

export const ROOMS: Room[] = [
  {
    id: 'agora',
    label: 'Agora',
    icon: Sun,
    tabs: [
      { id: 'hoje', label: 'Hoje', icon: Sun },
      { id: 'agenda', label: 'Agenda', icon: CalendarDays },
    ],
  },
  {
    id: 'nos',
    label: 'Nós',
    icon: Heart,
    tabs: [
      { id: 'nos', label: 'Casal', icon: Heart },
      { id: 'financas', label: 'Dinheiro', icon: Wallet },
    ],
  },
  { id: 'cabeca', label: 'Cabeça', icon: Lightbulb, tabs: [{ id: 'ideias', label: 'Ideias', icon: Lightbulb }] },
  {
    id: 'eu',
    label: 'Eu',
    icon: User,
    tabs: [
      { id: 'rotinas', label: 'Cuidados', icon: HeartPulse },
      { id: 'ajustes', label: 'Ajustes', icon: Settings },
    ],
  },
]

export function roomOf(tab: Tab): Room {
  return ROOMS.find((r) => r.tabs.some((t) => t.id === tab)) ?? ROOMS[0]!
}
