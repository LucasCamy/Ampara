import { describe, expect, it } from 'vitest'
import { buildMedication, buildRoutine, medicationToInput } from './catalog'
import { careLook, careSummary, doneRatio, leastUsedColor, recentDays } from './care'
import { emptyLog, logId } from './medication'
import type { DoseItem } from './today'
import type { DoseStatus, Medication, MedicationLog } from './types'

const med = (p: Partial<Medication> = {}): Medication => ({
  id: 'm1',
  kind: 'MED',
  ownerId: 'A',
  name: 'Losartana',
  dosage: '1 comprimido',
  times: ['08:00'],
  weekdays: [],
  stockCount: null,
  lowStockThreshold: 5,
  notifyPartnerOnDelay: false,
  delayMinutesThreshold: 30,
  updatedAt: '',
  ...p,
})

const logs = (m: Medication, entries: [string, DoseStatus, string?][]) =>
  Object.fromEntries(
    entries.map(([date, status, time = '08:00']) => [logId(m.id, date, time), { ...emptyLog(m, date, time, ''), status } as MedicationLog]),
  )

describe('aparência do cartão', () => {
  it('usa o que foi escolhido no cadastro', () => {
    expect(careLook(med({ color: 'rosa', icon: 'moon' }))).toEqual({ color: 'rosa', icon: 'moon' })
  })

  it('sem escolha, as cores do mesmo grupo não se repetem e não dependem da ordem da lista', () => {
    const group = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'].map((id) => med({ id }))
    const colors = group.map((m) => careLook(m, group).color)
    expect(new Set(colors).size).toBe(6)
    expect(group.map((m) => careLook(m, [...group].reverse()).color)).toEqual(colors)
  })

  it('a cor escolhida por um item não se repete no automático, e item novo não muda os antigos', () => {
    const old = med({ id: 'm1' })
    const picked = med({ id: 'm2', color: 'azul' })
    expect(careLook(old, [old, picked]).color).not.toBe('azul')
    const newer = med({ id: 'm0', color: leastUsedColor(['azul', careLook(old, [old, picked]).color]) })
    expect(careLook(old, [old, picked, newer]).color).toBe(careLook(old, [old, picked]).color)
  })

  it('o ícone vem do nome', () => {
    expect(careLook(med({ kind: 'ROUTINE', name: 'Remédio do gato' })).icon).toBe('cat')
    expect(careLook(med({ kind: 'ROUTINE', name: 'Beber água' })).icon).toBe('glass')
    expect(careLook(med({ kind: 'ROUTINE', name: 'Arrumar a mesa' })).icon).toBe('repeat')
    expect(careLook(med()).icon).toBe('pill')
  })

  it('valor desconhecido vindo da nuvem cai no automático', () => {
    const look = careLook(med({ color: 'verde' as never, icon: 'foguete' as never }))
    expect(look).toEqual(careLook(med()))
  })

  it('o cadastro grava a escolha e a edição sem escolha não cria campos', () => {
    const base = { name: 'X', dosage: '1', times: ['08:00'], stock: '', shareWithPartner: false }
    const plain = buildMedication(base, 'A', 'm9', '')
    expect('color' in plain).toBe(false)
    const colored = buildMedication({ ...base, color: 'ciano', icon: 'sun' }, 'A', 'm9', '')
    expect(medicationToInput(colored)).toMatchObject({ color: 'ciano', icon: 'sun' })
    const routine = buildRoutine({ title: 'Y', times: ['08:00'], weekdays: [], instruction: '', responsible: 'ANY', stock: '', stockUnit: '', color: 'violeta' }, 'A', 'r1', '')
    expect(routine.color).toBe('violeta')
  })
})

describe('últimos 7 dias', () => {
  const today = '2026-12-01' // terça

  it('marca feito, pulado e sem registro, e não cobra o que veio antes do primeiro registro', () => {
    const m = med()
    const days = recentDays(
      logs(m, [
        ['2026-11-27', 'TAKEN'],
        ['2026-11-28', 'SKIPPED'],
        ['2026-11-30', 'TAKEN'],
      ]),
      m,
      today,
      m.times,
    )
    expect(days.map((d) => d.mark)).toEqual(['off', 'off', 'done', 'skipped', 'open', 'done', 'open'])
    // pulado e o hoje em aberto ficam de fora da conta
    expect(doneRatio(days)).toEqual({ done: 2, total: 3 })
  })

  it('respeita os dias da semana', () => {
    const m = med({ weekdays: [1] })
    const days = recentDays(logs(m, [['2026-11-16', 'TAKEN']]), m, today, m.times)
    expect(days.filter((d) => d.mark === 'open').map((d) => d.date)).toEqual(['2026-11-30'])
  })

  it('com vários horários, o dia só fica feito quando todos foram', () => {
    const m = med({ times: ['08:00', '20:00'] })
    const half = recentDays(logs(m, [[today, 'TAKEN']]), m, today, m.times)
    expect(half.at(-1)?.mark).toBe('open')
    const full = recentDays(logs(m, [[today, 'TAKEN'], [today, 'TAKEN', '20:00']]), m, today, m.times)
    expect(full.at(-1)?.mark).toBe('done')
  })

  it('item sem registro nenhum começa hoje', () => {
    const days = recentDays({}, med(), today, ['08:00'])
    expect(doneRatio(days)).toEqual({ done: 0, total: 0 })
  })
})

describe('resumo do dia', () => {
  const dose = (view: DoseItem['view'], time: string): DoseItem => ({ med: med({ name: view }), log: emptyLog(med(), '2026-12-01', time, ''), view })

  it('o atrasado passa na frente do horário atual e do que vem depois', () => {
    const s = careSummary([dose('TAKEN', '07:00'), dose('UPCOMING', '08:00'), dose('DUE', '12:00'), dose('LATE', '11:00'), dose('SKIPPED', '06:00')])
    expect(s.next?.view).toBe('LATE')
    expect(s).toMatchObject({ done: 1, total: 5 })
  })

  it('sem pendências não há próximo', () => {
    expect(careSummary([dose('TAKEN', '07:00')]).next).toBeNull()
  })
})
