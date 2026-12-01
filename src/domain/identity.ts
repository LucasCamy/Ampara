import type { DoseItem } from './today'
import type { CareColor, EventKind, ShopCategory, SpecialDateKind, Task, TaskEffort, TxCategory } from './types'

/**
 * Cor de identificação das demais telas (a mesma paleta de Cuidados). Cada tipo de coisa tem sempre a
 * mesma cor, para reconhecer sem ler. Nunca indica estado: isso continua em ícone, texto e traço.
 */
export const TX_COLOR: Record<TxCategory, CareColor> = {
  MARKET: 'ciano',
  FOOD: 'rosa',
  HOME: 'azul',
  HEALTH: 'magenta',
  TRANSPORT: 'violeta',
  LEISURE: 'magenta',
  OTHER: 'ardosia',
}

export const SHOP_COLOR: Record<ShopCategory, CareColor> = { MARKET: 'ciano', PHARMACY: 'rosa', HOME: 'azul', OTHER: 'ardosia' }

export const EVENT_COLOR: Record<EventKind, CareColor> = { COUPLE: 'rosa', PERSONAL: 'azul', HEALTH: 'ciano', BILL: 'ardosia' }

export const DATE_COLOR: Record<SpecialDateKind, CareColor> = { ANNIVERSARY: 'rosa', BIRTHDAY: 'magenta', OTHER: 'ciano' }

export const EFFORT_COLOR: Record<TaskEffort, CareColor> = { QUICK_5M: 'ciano', FOCUS: 'violeta' }

/** Áreas das Ideias, pela chave do id ('A:saude'). Área criada depois fica em cinza azulado. */
export const AREA_COLOR: Record<string, CareColor> = {
  trabalho: 'azul',
  estudos: 'violeta',
  saude: 'rosa',
  casa: 'ciano',
  dinheiro: 'ardosia',
  relacoes: 'magenta',
  projetos: 'azul',
  lazer: 'violeta',
}

export const areaKey = (areaId: string) => areaId.slice(areaId.indexOf(':') + 1)

/** Cor estável para itens sem categoria (caixinhas): pela ordem de criação */
export const colorByIndex = (index: number): CareColor => (['azul', 'rosa', 'ciano', 'violeta', 'ardosia', 'magenta'] as const)[index % 6]!

/** Quanto do dia já foi: doses de hoje (puladas ficam de fora) e tarefas do dia de quem está usando */
export function dayProgress(doses: DoseItem[], tasks: Task[]): { done: number; total: number } {
  const counted = doses.filter((d) => d.view !== 'SKIPPED')
  const mine = tasks.filter((t) => t.status !== 'ARCHIVED')
  return {
    done: counted.filter((d) => d.view === 'TAKEN').length + mine.filter((t) => t.status === 'DONE').length,
    total: counted.length + mine.length,
  }
}
