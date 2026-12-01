import { addDays } from './dates'
import { isScheduledOn, logId } from './medication'
import type { DoseItem } from './today'
import type { CareColor, CareIcon, DateKey, Medication, MedicationLog, TimeKey } from './types'

/**
 * Aparência e leitura dos cartões de Cuidados (remédios e rotinas).
 * Cor e ícone servem para reconhecer o item sem ler; nunca indicam estado.
 */

// a ordem alterna tons distantes: é a sequência das cores automáticas
export const CARE_COLORS: Record<CareColor, string> = {
  azul: 'Azul',
  rosa: 'Rosa',
  ciano: 'Ciano',
  violeta: 'Violeta',
  ardosia: 'Cinza azulado',
  magenta: 'Magenta',
}

export const CARE_ICONS: Record<CareIcon, string> = {
  pill: 'Comprimido',
  drop: 'Gota',
  glass: 'Copo de água',
  heart: 'Coração',
  sun: 'Sol',
  moon: 'Lua',
  bed: 'Cama',
  shower: 'Banho',
  utensils: 'Refeição',
  dumbbell: 'Exercício',
  shirt: 'Roupa',
  trash: 'Lixo',
  sprout: 'Planta',
  cat: 'Gato',
  dog: 'Cachorro',
  repeat: 'Rotina',
}

const COLOR_KEYS = Object.keys(CARE_COLORS) as CareColor[]

/** Palavra no nome que sugere o ícone; a primeira que casar vale */
const ICON_HINTS: [RegExp, CareIcon][] = [
  [/\bgat[oa]/, 'cat'],
  [/\b(cachorr|cadela|dog\b|passear)/, 'dog'],
  [/\b(lixo|reciclave)/, 'trash'],
  [/\b(planta|regar|horta|jardim)/, 'sprout'],
  [/\b(agua|beber|hidrat)/, 'glass'],
  [/\b(banho|dente|higiene)/, 'shower'],
  [/\b(roupa|lavar)/, 'shirt'],
  [/\b(cozinh|comer|almoc|jantar|cafe|louca)/, 'utensils'],
  [/\b(academia|treino|caminha|exercicio|alongar)/, 'dumbbell'],
  [/\b(dormir|sono|cama)/, 'bed'],
  [/\b(gotas?\b|colirio|vitamina d)/, 'drop'],
]

const plain = (v: string) => v.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

type Looked = Pick<Medication, 'id' | 'name' | 'kind' | 'ownerId' | 'color' | 'icon'>

const chosen = (c: CareColor | null | undefined): c is CareColor => !!c && c in CARE_COLORS

/** A cor menos usada (empate: ordem da paleta), para itens vizinhos não ficarem iguais */
export function leastUsedColor(used: Iterable<CareColor>): CareColor {
  const count = new Map<CareColor, number>(COLOR_KEYS.map((c) => [c, 0]))
  for (const c of used) count.set(c, (count.get(c) ?? 0) + 1)
  return COLOR_KEYS.reduce((best, c) => (count.get(c)! < count.get(best)! ? c : best))
}

/** Itens que aparecem juntos: rotinas da casa, ou os remédios de uma pessoa */
export const sameGroup = (a: Pick<Medication, 'kind' | 'ownerId'>, b: Pick<Medication, 'kind' | 'ownerId'>) => a.kind === b.kind && a.ownerId === b.ownerId

/**
 * Cor automática dos itens sem escolha. Depende só dos dados (ordem por id), então é igual nos dois aparelhos.
 * Cadastro novo já grava a própria cor, o que mantém as antigas no lugar.
 */
function autoColor(med: Looked, peers: Looked[]): CareColor {
  const group = peers.filter((p) => p.id !== med.id && sameGroup(p, med))
  const used = group.map((p) => p.color).filter(chosen)
  for (const item of [...group.filter((p) => !chosen(p.color)), med].sort((a, b) => a.id.localeCompare(b.id))) {
    const color = leastUsedColor(used)
    if (item.id === med.id) return color
    used.push(color)
  }
  return leastUsedColor(used)
}

/** Cor e ícone do item: o escolhido no cadastro ou um automático (`peers`: os demais cadastros) */
export function careLook(med: Looked, peers: Looked[] = []): { color: CareColor; icon: CareIcon } {
  const name = plain(med.name)
  const hinted = ICON_HINTS.find(([re]) => re.test(name))?.[1]
  return {
    color: chosen(med.color) ? med.color : autoColor(med, peers),
    icon: med.icon && med.icon in CARE_ICONS ? med.icon : (hinted ?? (med.kind === 'ROUTINE' ? 'repeat' : 'pill')),
  }
}

export type DayMark = 'done' | 'skipped' | 'open' | 'off'

export interface CareDay {
  date: DateKey
  mark: DayMark
}

/**
 * Os últimos `size` dias de um item, terminando em `today`, para os horários pedidos.
 * 'off' = não era dia (agenda, pausa da cartela ou antes do primeiro registro do item).
 */
export function recentDays(logs: Record<string, MedicationLog>, med: Medication, today: DateKey, times: TimeKey[], size = 7): CareDay[] {
  // o cadastro não guarda a data de criação: antes do primeiro registro não há o que cobrar
  let first = today
  for (const log of Object.values(logs)) if (log.medicationId === med.id && log.scheduledDate < first) first = log.scheduledDate
  return Array.from({ length: size }, (_, i) => {
    const date = addDays(today, i - size + 1)
    const states = times.map((t) => logs[logId(med.id, date, t)]?.status)
    const resolved = states.every((s) => s === 'TAKEN' || s === 'SKIPPED')
    const mark: DayMark =
      resolved && states.length > 0
        ? states.includes('SKIPPED')
          ? 'skipped'
          : 'done'
        : date < first || !isScheduledOn(med, date)
          ? 'off'
          : 'open'
    return { date, mark }
  })
}

/** "5 de 6 dias": pulado, dia fora da agenda e o hoje ainda em aberto não contam contra a pessoa */
export function doneRatio(days: CareDay[]): { done: number; total: number } {
  const done = days.filter((d) => d.mark === 'done').length
  const missed = days.slice(0, -1).filter((d) => d.mark === 'open').length
  return { done, total: done + missed }
}

const PRIORITY = { SNOOZED_WATER: 0, LATE: 1, DUE: 2, UPCOMING: 3 } as const

/** Resumo do dia: o que pede atenção agora e quanto já foi */
export function careSummary(doses: DoseItem[]): { next: DoseItem | null; done: number; total: number } {
  const pending = doses
    .filter((d) => d.view !== 'TAKEN' && d.view !== 'SKIPPED')
    .map((d) => ({ d, rank: PRIORITY[d.view as keyof typeof PRIORITY] }))
    .sort((a, b) => a.rank - b.rank || a.d.log.scheduledTime.localeCompare(b.d.log.scheduledTime))
  return { next: pending[0]?.d ?? null, done: doses.filter((d) => d.view === 'TAKEN').length, total: doses.length }
}
