import { describe, expect, it } from 'vitest'
import { areaKey, colorByIndex, dayProgress } from './identity'
import type { DoseItem } from './today'
import type { Task } from './types'

const dose = (view: DoseItem['view']) => ({ view }) as DoseItem
const task = (status: Task['status']) => ({ status }) as Task

describe('identificação das telas', () => {
  it('o dia soma doses e tarefas; pulada e arquivada não contam contra', () => {
    expect(dayProgress([dose('TAKEN'), dose('LATE'), dose('SKIPPED')], [task('DONE'), task('PENDING'), task('ARCHIVED')])).toEqual({ done: 2, total: 4 })
  })

  it('dia sem nada', () => {
    expect(dayProgress([], [])).toEqual({ done: 0, total: 0 })
  })

  it('área pela chave e cor por ordem que se repete', () => {
    expect(areaKey('A:saude')).toBe('saude')
    expect(colorByIndex(0)).toBe(colorByIndex(6))
    expect(colorByIndex(0)).not.toBe(colorByIndex(1))
  })
})
