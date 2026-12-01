import { firstName } from '../domain/format'
import { Brain, Check, CircleCheck, CircleDashed, Clock, Ellipsis, LifeBuoy, Mail, MoveRight, Zap } from 'lucide-react'
import { useState } from 'react'
import { formatClock, formatDuration } from '../domain/format'
import type { DoseView } from '../domain/medication'
import { minutesLate } from '../domain/medication'
import { EFFORT_COLOR } from '../domain/identity'
import type { DoseItem } from '../domain/today'
import type { Task } from '../domain/types'
import { postponeTask, sendTaskToPartner, snoozeDose, takeDose, toggleTask } from '../store/actions'
import { useSecondNow } from '../store/clock'
import { ownerLabel, toneOf, useIsSolo, usePeople } from '../store/hooks'
import { ui } from '../store/ui'
import { Button, cx, OwnerTag, StatusBadge } from './ui'

export function Countdown({ until }: { until: string }) {
  const now = useSecondNow()
  const ms = new Date(until).getTime() - now
  return (
    <span className="font-data" aria-label={`Faltam ${formatDuration(ms)} minutos`}>
      {formatDuration(ms)}
    </span>
  )
}

export const formatLate = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`)

export function DoseStatus({ dose, now }: { dose: DoseItem; now: Date }) {
  const { log } = dose
  switch (dose.view) {
    case 'TAKEN':
      return <StatusBadge kind="ok">{dose.med.kind === 'ROUTINE' ? 'Feito' : 'Tomado'} às {log.takenAt ? formatClock(log.takenAt) : ''}</StatusBadge>
    case 'SKIPPED':
      return <StatusBadge kind="skipped">Dose pulada</StatusBadge>
    case 'SNOOZED_WATER':
      return (
        <StatusBadge kind="snooze">
          Pegando água · <Countdown until={log.snoozeUntil as string} />
        </StatusBadge>
      )
    case 'LATE':
      return <StatusBadge kind="late">Atrasado há {formatLate(minutesLate(log, now))}</StatusBadge>
    case 'DUE':
      return <StatusBadge kind="pending">Agora · {log.scheduledTime}</StatusBadge>
    case 'UPCOMING':
      return <StatusBadge kind="pending">Previsto {log.scheduledTime}</StatusBadge>
  }
}

export const doseBorder = (v: DoseView) =>
  v === 'TAKEN' ? 'ledger-ok' : v === 'LATE' ? 'ledger-err' : v === 'SKIPPED' ? 'ledger-solid' : 'ledger-dashed'

/** Confirmação em 2 estágios: Já engoli / Pegando água (+5 min) */
export function DoseActions({
  dose,
  size = 'md',
  stack,
  onAfter,
}: {
  dose: DoseItem
  size?: 'md' | 'lg'
  /** cartão estreito: um botão por linha, e o verde só no que é para agora */
  stack?: boolean
  onAfter?: () => void
}) {
  const { med, log, view } = dose
  if (view === 'TAKEN' || view === 'SKIPPED') return null
  const routine = med.kind === 'ROUTINE'
  return (
    <div className={cx('flex gap-2', stack ? 'flex-col' : 'flex-wrap')}>
      <Button
        variant={stack && view === 'UPCOMING' ? 'secondary' : 'primary'}
        block={stack}
        size={size}
        icon={Check}
        data-testid="dose-take"
        onClick={() => {
          takeDose(med.id, log.scheduledDate, log.scheduledTime)
          onAfter?.()
        }}
        className={stack ? undefined : 'grow basis-[120px]'}
      >
        {routine ? 'Feito' : 'Já engoli'}
      </Button>
      {!routine && !(stack && view === 'UPCOMING') ? (
        <Button
          block={stack}
          variant="secondary"
          size={size}
          icon={stack ? undefined : Clock}
          data-testid="dose-snooze"
          onClick={() => {
            snoozeDose(med.id, log.scheduledDate, log.scheduledTime)
            onAfter?.()
          }}
          className={cx('border-dashed', !stack && 'grow basis-[120px]')}
          aria-label={view === 'SNOOZED_WATER' ? 'Mais 5 minutos pegando água' : 'Pegando água (+5 min)'}
        >
          {view === 'SNOOZED_WATER' ? 'Mais 5 min' : stack ? 'Água +5 min' : (
            <>
              <span className="sm:hidden">Água +5 min</span>
              <span className="hidden sm:inline">Pegando água (+5 min)</span>
            </>
          )}
        </Button>
      ) : null}
    </div>
  )
}

export function EffortTag({ effort }: { effort: Task['effort'] }) {
  return (
    <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-muted">
      {effort === 'QUICK_5M' ? <Zap size={13} aria-hidden /> : <Brain size={13} aria-hidden />}
      {effort === 'QUICK_5M' ? 'Rápida 5 min' : 'Foco'}
    </span>
  )
}

/** Linha de tarefa com conclusão em 1 toque. Adiar, enviar e ajuda ficam em "Mais opções" quando há várias. */
export function TaskRow({
  task,
  actions = ['help'],
  hideTime,
}: {
  task: Task
  /** quando a hora já está numa coluna ao lado */
  hideTime?: boolean
  actions?: ('help' | 'postpone' | 'send')[]
}) {
  const { viewer, partner, profiles } = usePeople()
  const isSolo = useIsSolo()
  const done = task.status === 'DONE'
  const sentToMe = task.sentBy !== null && task.sentBy !== viewer && task.assignedTo === viewer
  const sentByMe = task.sentBy === viewer && task.assignedTo !== viewer
  const canPostpone = !done && actions.includes('postpone')
  const canSend = !done && !isSolo && actions.includes('send') && task.assignedTo === viewer
  // uma ação só (ajuda) fica direto no cartão; várias viram um botão, para a lista não virar uma parede de botões
  const grouped = canPostpone || canSend
  const [more, setMore] = useState(false)
  const canHelp = !done && actions.includes('help')
  const quick = 'press hoverable inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-[12px] border border-line px-2 text-[14px] font-semibold text-action'
  return (
    <li
      data-testid="task-row"
      data-task-title={task.title}
      data-care={EFFORT_COLOR[task.effort]}
      data-filled={done ? true : undefined}
      className={cx('care-card p-2', done ? 'ledger-ok' : 'border border-line')}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={done ? `Reabrir: ${task.title}` : `Concluir: ${task.title}`}
          onClick={() => toggleTask(task.id)}
          className="press care-icon inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px]"
        >
          {done ? (
            <CircleCheck size={28} strokeWidth={2.4} aria-hidden />
          ) : (
            <CircleDashed size={28} aria-hidden />
          )}
        </button>
        <div className="care-soft min-w-0 flex-1 py-1.5">
          <p className={cx('text-[15px] leading-snug font-semibold break-words', done ? 'text-muted' : 'text-ink')}>{task.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <OwnerTag tone={toneOf(task.assignedTo)}>{ownerLabel(task.assignedTo, viewer, partner)}</OwnerTag>
            <EffortTag effort={task.effort} />
            {task.dueTime && !hideTime ? <span className="font-data text-[13px] text-muted">{task.dueTime}</span> : null}
            {sentToMe ? (
              <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-couple">
                <Mail size={13} aria-hidden /> Enviada por {firstName(profiles[task.sentBy!].displayName)}
              </span>
            ) : null}
            {sentByMe ? (
              <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-muted">
                <MoveRight size={13} aria-hidden /> Você enviou
              </span>
            ) : null}
            {done ? (
              <StatusBadge kind="ok" className="min-h-6 text-[12px]">
                Feita{task.completedBy ? ` por ${task.completedBy === viewer ? 'você' : firstName(profiles[task.completedBy].displayName)}` : ''}
              </StatusBadge>
            ) : null}
          </div>
        </div>
        {grouped ? (
          <button
            type="button"
            onClick={() => setMore((m) => !m)}
            aria-expanded={more}
            aria-label={`Mais opções: ${task.title}`}
            data-testid="task-more"
            className={cx('press inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px]', more ? 'bg-subtle text-ink' : 'hoverable text-muted')}
          >
            <Ellipsis size={20} aria-hidden />
          </button>
        ) : canHelp ? (
          <button
            type="button"
            onClick={() => ui.openSheet('sos', { taskId: task.id })}
            aria-label={`${isSolo ? 'Destravar' : 'Pedir ajuda com'}: ${task.title}`}
            className="press hoverable inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] text-muted"
          >
            <LifeBuoy size={20} aria-hidden />
          </button>
        ) : null}
      </div>
      {/* ações na largura toda do cartão, uma por linha: o nome inteiro, sem apertar */}
      {grouped && more ? (
        <div className="mt-2 grid grid-cols-1 gap-2">
          {canPostpone ? (
            <button type="button" onClick={() => postponeTask(task.id)} aria-label={`Adiar para amanhã: ${task.title}`} className={quick}>
              <MoveRight size={15} aria-hidden /> Deixar para amanhã
            </button>
          ) : null}
          {canSend ? (
            <button type="button" onClick={() => sendTaskToPartner(task.id)} aria-label={`Enviar para ${firstName(partner.displayName)}: ${task.title}`} className={quick}>
              <Mail size={15} aria-hidden /> Enviar para {firstName(partner.displayName)}
            </button>
          ) : null}
          {canHelp ? (
            <button type="button" onClick={() => ui.openSheet('sos', { taskId: task.id })} aria-label={`${isSolo ? 'Destravar' : 'Pedir ajuda com'}: ${task.title}`} className={quick}>
              <LifeBuoy size={15} aria-hidden /> {isSolo ? 'Destravar' : 'Pedir ajuda'}
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}
