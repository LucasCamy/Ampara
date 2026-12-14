import { firstName } from '../../domain/format'
import { CalendarClock, ChevronDown, ChevronUp, Coffee, HandHeart, HeartHandshake, Inbox, LifeBuoy, ListPlus, Sparkles, Sunrise } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CATEGORIES } from '../../components/categories'
import { DoseActions, DoseStatus, doseBorder, TaskRow } from '../../components/domain'
import { EVENT_ICON, IdentityIcon } from '../../components/identity'
import { Button, cx, EmptyState, OwnerTag, SectionHeader, Segmented, StatusBadge, Title } from '../../components/ui'
import { greeting, toDateKey } from '../../domain/dates'
import { formatCents, plural } from '../../domain/format'
import { careLook } from '../../domain/care'
import { dayProgress, EVENT_COLOR, TX_COLOR } from '../../domain/identity'
import { stockDaysLeft } from '../../domain/medication'
import { visibleTransactions } from '../../domain/privacy'
import { filterTasks, leftoverTasks, tasksForDay, type ScopeFilter } from '../../domain/tasks'
import { dosesFor, eventsVisibleTo, nextAction, partnerDelayAlerts, upcomingEvents, type DoseItem } from '../../domain/today'
import type { HelpRequest, Transaction } from '../../domain/types'
import { archiveTasks, bringTasksToToday, markBillPaid, resolveHelp, respondHelp, seeNudge, sendNudge } from '../../store/actions'
import { useNow } from '../../store/clock'
import { useData } from '../../store/data'
import { possessive, useIsSolo, usePeople } from '../../store/hooks'
import { ui } from '../../store/ui'
import { CycleTodayCards } from '../cycle/CycleSection'
import { CARE_ICON_MAP } from '../routines/CareCard'
import { PackTodayCards } from '../routines/PackInfo'
import { SpecialDatesTodayCards } from '../us/DatesGiftsSection'
import { ComfortList, MyMoodCard, PartnerMoodCard } from '../us/MoodSection'
import { FocusTodayCard } from '../us/FocusSection'
import { ENERGY } from '../shell/TopBar'
import { DayListenButton } from './DayListenButton'
import { RitualCard } from './RitualCard'
import { SuggestionCard } from './SuggestionCard'

const HELP_TYPE = {
  TAKE_OVER: 'Assumir por mim',
  BODY_DOUBLING: 'Fazer junto (body doubling)',
  REMIND_ME: 'Me lembrar mais tarde',
} as const
const URGENCY = { NOW: 'Agora', TODAY: 'Ainda hoje', THIS_WEEK: 'Até o fim da semana' } as const

export function TodayScreen() {
  const now = useNow()
  const today = toDateKey(now)
  const { viewer, me, partner } = usePeople()
  const isSolo = useIsSolo()
  const state = useData((s) => s)
  const [filter, setFilter] = useState<ScopeFilter>('ALL')
  const [showAll, setShowAll] = useState(false)
  const [canWaitOpen, setCanWaitOpen] = useState(false)

  const d = useMemo(() => {
    const tasks = Object.values(state.tasks)
    const visible = filterTasks(tasks, viewer, 'ALL')
    const myDoses = dosesFor(state, viewer, today, now)
    const events = eventsVisibleTo(Object.values(state.events), viewer)
    const todayTasks = tasksForDay(visible, today)
    return {
      doses: myDoses,
      next: nextAction(myDoses, events, todayTasks.filter((t) => t.assignedTo === viewer || t.assignedTo === null), now),
      todayTasks,
      progress: dayProgress(myDoses, todayTasks.filter((t) => t.assignedTo === viewer || t.assignedTo === null)),
      leftovers: leftoverTasks(visible.filter((t) => t.assignedTo === viewer || t.assignedTo === null), today),
      upcoming: upcomingEvents(events, now),
      alerts: isSolo ? [] : partnerDelayAlerts(state, viewer, now),
      helpIn: Object.values(state.helpRequests).filter((h) => !isSolo && h.requesterId !== viewer && h.status === 'OPEN'),
      helpAnswered: Object.values(state.helpRequests).filter((h) => !isSolo && h.requesterId === viewer && h.status === 'ACCEPTED'),
      helpWaiting: Object.values(state.helpRequests).filter((h) => !isSolo && h.requesterId === viewer && h.status === 'OPEN'),
      nudges: Object.values(state.nudges).filter((n) => !isSolo && n.to === viewer && !n.seenAt),
      nudgedLogs: new Map(Object.values(state.nudges).filter((n) => n.from === viewer).map((n) => [n.medicationLogId, n.createdAt])),
      inboxCount: visible.filter((t) => t.status === 'PENDING' && !t.dueDate).length,
      bills: visibleTransactions(Object.values(state.transactions), viewer, { A: state.profiles.A!, B: state.profiles.B! }).filter((t) => t.type === 'EXPENSE' && (t.scope === 'COUPLE' || t.createdBy === viewer) && t.status === 'PREDICTED_DASHED' && t.competenceDate <= today),
    }
  }, [state, viewer, today, now, isSolo])

  const overload = me.energy === 'OVERLOAD'
  const filtered = filterTasks(d.todayTasks, viewer, isSolo ? 'ALL' : filter)
  const bills = d.bills.filter((bill) => isSolo || filter === 'ALL' || (filter === 'US' ? bill.scope === 'COUPLE' : filter === 'MINE' && bill.scope === 'PERSONAL'))
  const focus = showAll ? filtered : filtered.slice(0, 3)
  const hiddenCount = filtered.length - focus.length

  const header = (
    <div className="mb-6 flex flex-col gap-3">
      <div>
        <p className="font-display text-[15px] font-bold text-muted first-letter:uppercase">{now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <Title anchor={`${greeting(now)}, ${firstName(me.displayName)}.`} rest={overload ? 'Só uma coisa por vez.' : undefined} />
      </div>
      {/* quanto do meu dia já foi; no modo sobrecarga não se mostra conta */}
      {!overload && d.progress.total ? (
        <div data-testid="day-progress" className="flex items-center gap-3">
          <div aria-hidden className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-subtle">
            <div className="room-dot h-full rounded-full" style={{ width: `${Math.round((d.progress.done / d.progress.total) * 100)}%` }} />
          </div>
          <p className="shrink-0 text-[15px] text-muted">
            <span className="font-data text-ink">{d.progress.done}</span> de <span className="font-data">{d.progress.total}</span> {d.progress.total === 1 ? 'feito' : 'feitos'}
          </p>
        </div>
      ) : null}
      {/* atalhos do dia lado a lado, mesma altura */}
      <div className="flex flex-wrap gap-2">
        <DayListenButton state={state} viewer={viewer} now={now} />
        {d.inboxCount > 0 ? <Button variant="quiet" size="sm" icon={Inbox} data-testid="today-inbox" onClick={() => ui.openInbox()}><span className="font-data">{d.inboxCount}</span> na Caixa de Entrada</Button> : null}
      </div>
      {!isSolo ? <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          {(() => {
            const E = ENERGY[partner.energy]
            return <E.icon size={17} aria-hidden className={partner.energy === 'OVERLOAD' ? 'text-err' : 'text-muted'} />
          })()}
          {firstName(partner.displayName)} está com {ENERGY[partner.energy].partner} hoje
        </span>
      </p> : null}
      {!isSolo && partner.energy === 'OVERLOAD' ? (
        <p data-testid="partner-calm" className="inline-flex items-center gap-2 self-start rounded-[16px] bg-subtle px-3.5 py-2.5 text-[15px] font-semibold text-ink">
          <HeartHandshake size={17} aria-hidden className="text-couple" />
          {firstName(partner.displayName)} ativou o Modo Calmo hoje. Pegue leve nos pedidos.
        </p>
      ) : null}
    </div>
  )

  const now_ = <NowCard next={d.next} />
  const helpButton = (
    <Button block variant="secondary" size="lg" icon={LifeBuoy} onClick={() => ui.openSheet('sos')} className="w-full border-err text-err" data-testid="overload-help">
      {isSolo ? 'Travei. Vamos por um passo pequeno' : `Pedir ajuda para ${firstName(partner.displayName)}`}
    </Button>
  )

  // 1) Urgente: o par precisa de mim agora, ou algo está acontecendo. Sempre visível, até no modo sobrecarga.
  const urgent = (
    <>
      <FocusTodayCard />
      {d.nudges.map((n) => (
        <section key={n.id} className="module ledger-dashed p-4 sm:p-5" aria-label="Lembrete carinhoso">
          <p className="flex items-center gap-2 text-[13px] font-bold text-couple">
            <HandHeart size={16} aria-hidden /> Lembrete carinhoso de {firstName(partner.displayName)}
          </p>
          <p className="mt-2 text-[16px] font-semibold text-ink">{n.message}</p>
          <div className="mt-3">
            <Button size="sm" variant="quiet" className="w-full sm:w-auto" onClick={() => seeNudge(n.id)}>
              Recebi, obrigado
            </Button>
          </div>
        </section>
      ))}

      {d.helpIn.map((h) => (
        <HelpInCard key={h.id} req={h} partnerName={firstName(partner.displayName)} />
      ))}

      {d.alerts.map((a) => {
        const sentAt = d.nudgedLogs.get(a.log.id)
        return (
          <section key={a.log.id} className="module ledger-err p-4 sm:p-5" data-testid="partner-delay-alert">
            <StatusBadge kind="late">Rede de apoio · atrasado</StatusBadge>
            <p className="mt-2 text-[16px] font-semibold text-ink">
              O remédio das <span className="font-data">{a.log.scheduledTime}</span> de {firstName(partner.displayName)} ainda consta pendente.
            </p>
            <p className="text-[14px] text-muted">{a.med.name}. Um lembrete gentil costuma ajudar.</p>
            <div className="mt-3">
              {sentAt ? (
                <StatusBadge kind="ok">Lembrete enviado às {new Date(sentAt).toTimeString().slice(0, 5)}</StatusBadge>
              ) : (
                <Button variant="primary" icon={HandHeart} onClick={() => sendNudge(a.log.id, a.med.name)} data-testid="send-nudge">
                  Mandar lembrete carinhoso
                </Button>
              )}
            </div>
          </section>
        )
      })}
    </>
  )

  // 3) Para hoje: o que pede atenção sem ser urgente, na ordem de importância. Até 3 à vista; o resto recolhido.
  const soft = (
    <TodayFeed>
      {d.helpAnswered.map((h) => (
        <section key={h.id} className="module ledger-ok p-4 sm:p-5" data-testid="help-answered">
          <StatusBadge kind="ok">{h.response === 'TAKE_OVER' ? `${firstName(partner.displayName)} assumiu` : `${firstName(partner.displayName)} vai fazer junto`}</StatusBadge>
          <p className="mt-2 text-[16px] font-semibold text-ink">{h.situation}</p>
          <div className="mt-3">
            <Button size="sm" variant="quiet" className="w-full sm:w-auto" onClick={() => resolveHelp(h.id)}>
              Combinado, obrigado
            </Button>
          </div>
        </section>
      ))}

      {!isSolo ? <PartnerMoodCard /> : null}
      {me.enabledModules?.cycle !== false ? <CycleTodayCards /> : null}
      <SpecialDatesTodayCards />
      <MyMoodCard />
      <PackTodayCards />
      {d.helpWaiting.map((h) => (
        <section key={h.id} className="card ledger-dashed p-4" data-testid="help-waiting">
          <StatusBadge kind="pending">Pedido enviado · aguardando {firstName(partner.displayName)}</StatusBadge>
          <p className="mt-2 text-[15px] font-semibold text-ink">{h.situation}</p>
          <p className="text-[13px] text-muted">
            {HELP_TYPE[h.helpType]} · {URGENCY[h.urgency]}
          </p>
        </section>
      ))}

      {d.leftovers.length > 0 ? (
        <section className="card ledger-dashed p-4" aria-label="Recomeço leve">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            <Sunrise size={18} aria-hidden className="text-warn" />
            {d.leftovers.length === 1 ? '1 item de antes ficou pendente.' : `${d.leftovers.length} itens de antes ficaram pendentes.`}
          </p>
          <p className="mt-1 text-[14px] text-muted">Quer trazer para hoje ou arquivar e recomeçar leve? Sem cobrança.</p>
          <ul className="mt-2 text-[14px] text-ink">
            {d.leftovers.slice(0, 3).map((t) => (
              <li key={t.id} className="truncate">
                · {t.title}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="quiet" className="grow basis-[130px]" onClick={() => bringTasksToToday(d.leftovers.map((t) => t.id))}>
              Trazer para hoje
            </Button>
            <Button size="sm" variant="secondary" className="grow basis-[130px]" onClick={() => archiveTasks(d.leftovers.map((t) => t.id))}>
              Arquivar e recomeçar
            </Button>
          </div>
        </section>
      ) : null}
    </TodayFeed>
  )

  // 2) Núcleo: o que fazer agora e o que vem nas próximas horas
  const focusSection = (
      <section aria-labelledby="foco-title">
        <SectionHeader id="foco-title" title="Foco do dia" rest="até 3 prioridades" />
        {/* filtro abaixo do título, na largura toda como na Agenda (ao lado do título ele não podia esticar) */}
        {!isSolo ? <div className="mb-3">
          <Segmented<ScopeFilter>
            label="Filtrar tarefas por pessoa"
            value={filter}
            onChange={(v) => {
              setFilter(v)
              setShowAll(false)
            }}
            size="sm"
            stretch
            options={[
              { value: 'ALL', label: 'Todos', testId: 'filter-ALL' },
              { value: 'MINE', label: 'Meu', testId: 'filter-MINE' },
              { value: 'PARTNER', label: possessive(partner), testId: 'filter-PARTNER' },
              { value: 'US', label: 'Nós', testId: 'filter-US' },
            ]}
          />
        </div> : null}
        {focus.length === 0 && bills.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="Nada urgente para agora."
            text="Aproveite o respiro. Se lembrar de algo, toque em Anotar."
            action={
              <Button variant="quiet" icon={ListPlus} onClick={() => ui.openSheet('task')}>
                Planejar algo para hoje
              </Button>
            }
          />
        ) : (
          <ul className="flex flex-col gap-2" data-testid="focus-list">
            {focus.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
            {bills.map((b) => <BillRow key={b.id} bill={b} />)}
          </ul>
        )}
        {hiddenCount > 0 ? (
          <button type="button" onClick={() => setShowAll(true)} className="press hoverable mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-[18px] bg-subtle px-3 font-display text-[15px] font-bold text-action">
            Ver mais {plural(hiddenCount, 'tarefa de hoje', 'tarefas de hoje')}
          </button>
        ) : null}
      </section>

  )
  const nextHours = (
      <section aria-labelledby="proximas-title">
        <SectionHeader id="proximas-title" title="Próximas horas" rest="sem surpresa" />
        <Timeline doses={d.doses} events={d.upcoming} now={now} />
      </section>
  )

  if (overload) {
    return (
      <div data-testid="today-overload">
        {header}
        <div className="flex flex-col gap-4">
          {now_}
          {helpButton}
          {isSolo ? <ComfortList owner={viewer} title="O que me acalma" /> : null}
          <details className="card group p-0" data-testid="can-wait" onToggle={(event) => setCanWaitOpen(event.currentTarget.open)}>
            <summary className="press flex min-h-14 cursor-pointer list-none items-center justify-between gap-2 px-4 text-[15px] font-semibold text-ink">
              <span className="flex items-center gap-2">
                <Coffee size={18} aria-hidden className="text-muted" /> Pode esperar
              </span>
              <span className="text-[13px] font-medium text-muted">Recolhido no modo sobrecarga</span>
            </summary>
            <div className="flex flex-col gap-4 border-t border-line p-4">
              {/* modo sobrecarga: uma coisa por vez; o urgente do par vem primeiro aqui dentro */}
              {urgent}
              {canWaitOpen ? <RitualCard /> : null}
              {focusSection}
              {soft}
              {nextHours}
            </div>
          </details>
        </div>
      </div>
    )
  }

  return (
    <div data-testid="today-normal">
      {header}
      {/*
        Celular: uma coluna na ordem de prioridade (agora, urgente, foco, ritual, próximas horas, para hoje).
        Computador: à esquerda o que fazer, à direita o contexto. "contents" desfaz as colunas no celular.
      */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <div className="order-1">{now_}</div>
          <div className="order-2 flex flex-col gap-4 empty:hidden">{urgent}</div>
          <div className="order-4">{focusSection}</div>
          <div className="order-5 empty:hidden">{soft}</div>
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <div className="order-3 empty:hidden"><RitualCard /></div>
          {/* "Depois, hoje": no celular fica fechado (uma coisa por vez); no computador é a coluna de contexto */}
          <div className="order-6">
            <Later>
              {nextHours}
              <div className="empty:hidden"><SuggestionCard /></div>
            </Later>
          </div>
          <div className="order-7 hidden lg:block">
            <Button variant="secondary" icon={LifeBuoy} onClick={() => ui.openSheet('sos')} className="w-full border-err text-err">
              {isSolo ? 'Travei' : `Pedir ajuda para ${firstName(partner.displayName)}`}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** O que pode esperar fica fechado no celular, com um resumo; abre num toque */
function Later({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <section aria-label="Depois, hoje" data-testid="later">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="depois-hoje"
        data-testid="later-toggle"
        className="press flex min-h-[72px] w-full items-center gap-3 rounded-[24px] bg-subtle px-5 text-left lg:hidden"
      >
        <CalendarClock size={22} aria-hidden className="room-mark shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-[18px] font-extrabold text-ink">Depois, hoje</span>
          <span className="block font-sans text-[14px] text-muted">Próximas horas e uma ideia para o dia</span>
        </span>
        {open ? <ChevronUp size={22} aria-hidden className="text-muted" /> : <ChevronDown size={22} aria-hidden className="text-muted" />}
      </button>
      <div id="depois-hoje" className={cx('flex-col gap-6 lg:flex', open ? 'mt-5 flex' : 'hidden')}>
        {children}
      </div>
    </section>
  )
}

function NowCard({ next }: { next: ReturnType<typeof nextAction> }) {
  const now = useNow()
  const meds = useData((s) => s.meds)
  if (next.kind === 'dose') {
    const { med, log, view } = next.dose
    const days = stockDaysLeft(med)
    return (
      <section data-room="agora" className={cx('hero now-hero p-5 sm:p-7', doseBorder(view))} aria-labelledby="agora-title" data-testid="now-card">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="font-display room-mark text-[14px] font-extrabold tracking-[0.06em] uppercase">Agora · <span className="font-data">{log.scheduledTime}</span></p>
          <DoseStatus dose={next.dose} now={now} />
        </div>
        <div className="mt-4 flex items-start gap-3">
          <IdentityIcon color={careLook(med, Object.values(meds)).color} icon={CARE_ICON_MAP[careLook(med).icon]} />
          <div className="min-w-0">
            <h2 id="agora-title" className="text-[26px] leading-[1.15] font-extrabold tracking-[-0.01em] text-ink sm:text-[30px]">
              {med.name}
            </h2>
            <p className="mt-1 text-[15px] text-ink/80">
              {med.dosage}
              {med.stockCount !== null ? (
                <>
                  {' · '}
                  <span className="font-data">{med.stockCount}</span> na caixa{days !== null ? `, dura uns ${days} dias` : ''}
                </>
              ) : null}
            </p>
          </div>
        </div>
        <div className="mt-5">
          <DoseActions dose={next.dose} size="lg" stack />
        </div>
      </section>
    )
  }
  if (next.kind === 'event') {
    const { event, minutesUntil } = next
    return (
      <section data-room="agora" className="hero now-hero ledger-dashed p-5 sm:p-7" data-testid="now-card">
        <p className="font-display room-mark text-[14px] font-extrabold tracking-[0.06em] uppercase">Agora · próximo compromisso</p>
        <div className="mt-4 flex items-start gap-3">
          <IdentityIcon color={EVENT_COLOR[event.kind]} icon={EVENT_ICON[event.kind]} />
          <div>
            <h2 className="text-[26px] leading-[1.15] font-extrabold text-ink">{event.title}</h2>
            <p className="mt-1 text-[15px] text-ink/80">
              <span className="font-data">
                {event.start} a {event.end}
              </span>{' '}
              · {minutesUntil > 0 ? `começa em ${minutesUntil} min` : 'acontecendo agora'}
            </p>
            {event.location ? <p className="mt-1 text-[15px] break-words text-ink/80">{event.location}</p> : null}
          </div>
        </div>
      </section>
    )
  }
  if (next.kind === 'task') {
    return (
      <section data-room="agora" className="hero now-hero p-5 sm:p-7" data-testid="now-card">
        <p className="font-display room-mark mb-4 text-[14px] font-extrabold tracking-[0.06em] uppercase">Agora · próxima ação</p>
        <ul>
          <TaskRow task={next.task} />
        </ul>
      </section>
    )
  }
  return (
    <section data-room="agora" className="hero now-hero p-5 sm:p-7" data-testid="now-card">
      <p className="font-display room-mark text-[14px] font-extrabold tracking-[0.06em] uppercase">Agora · próxima ação</p>
      <p className="font-display mt-3 flex items-center gap-2 text-[24px] font-extrabold text-ink">
        <Sparkles size={24} aria-hidden className="room-mark" /> Nada urgente para agora.
      </p>
      <p className="mt-1 text-[16px] text-ink/80">Aproveite o respiro.</p>
    </section>
  )
}

function HelpInCard({ req, partnerName }: { req: HelpRequest; partnerName: string }) {
  return (
    <section className="module border border-err p-4 sm:p-5" data-testid="help-request-card" aria-label={`Pedido de apoio de ${partnerName}`}>
      <StatusBadge kind="sos">Pedido de apoio de {partnerName}</StatusBadge>
      <p className="mt-2 text-[16px] font-bold text-ink sm:text-[17px]">{req.situation}</p>
      <p className="mt-1 text-[14px] text-muted">
        {HELP_TYPE[req.helpType]} · <span className="font-semibold text-ink">{URGENCY[req.urgency]}</span>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" size="compact" icon={HandHeart} onClick={() => respondHelp(req.id, 'TAKE_OVER')} className="grow basis-[130px]" data-testid="help-take-over" aria-label="Deixa comigo (assumir)">
          Deixa comigo
        </Button>
        <Button variant="secondary" size="compact" icon={HeartHandshake} onClick={() => respondHelp(req.id, 'TOGETHER')} className="grow basis-[130px]" data-testid="help-together" aria-label="Vamos fazer juntos">
          Fazer juntos
        </Button>
      </div>
      {/* as ações vêm primeiro; a lista do que acalma abre quando quiser ler */}
      <ComfortList collapsed owner={req.requesterId} title={`O que costuma acalmar ${partnerName.split(' ')[0]}`} />
    </section>
  )
}

function BillRow({ bill }: { bill: Transaction }) {
  const { viewer } = usePeople()
  const today = toDateKey(useNow())
  return (
    <li className="flex items-center gap-3 rounded-[18px] bg-surface p-3 ledger-dashed">
      <IdentityIcon color={TX_COLOR[bill.category]} icon={CATEGORIES[bill.category].icon} />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold text-ink">Pagar {bill.description.toLowerCase()}</p>
        <p className="text-[13px] text-muted">
          Previsto <span className="font-data whitespace-nowrap">{formatCents(bill.amountCents)}</span> · {bill.scope === 'PERSONAL' ? 'sua conta' : 'conta do casal'}, {bill.competenceDate < today ? <>venceu em <span className="font-data">{bill.competenceDate.split('-').reverse().join('/')}</span></> : 'vence hoje'}
        </p>
        <OwnerTag tone={bill.scope === 'PERSONAL' ? (viewer === 'A' ? 'a' : 'b') : 'us'}>{bill.scope === 'PERSONAL' ? 'Meu' : 'Nós'}</OwnerTag>
      </div>
      <Button size="sm" variant="quiet" onClick={() => markBillPaid(bill.id, viewer)}>
        Paguei
      </Button>
    </li>
  )
}

function Timeline({ doses, events, now }: { doses: DoseItem[]; events: ReturnType<typeof upcomingEvents>; now: Date }) {
  const meds = useData((s) => s.meds)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const items = [
    ...doses
      .filter((d) => d.view !== 'TAKEN' && d.view !== 'SKIPPED')
      .filter((d) => {
        const [h, m] = d.log.scheduledTime.split(':').map(Number)
        const t = (h ?? 0) * 60 + (m ?? 0)
        return t >= nowMin - 60 && t <= nowMin + 240
      })
      .map((d) => {
        const look = careLook(d.med, Object.values(meds))
        return { key: d.log.id, time: d.log.scheduledTime, title: d.med.name, kind: d.med.kind === 'ROUTINE' ? 'Rotina' : 'Remédio', dashed: true, color: look.color, icon: CARE_ICON_MAP[look.icon] }
      }),
    ...events.map((e) => ({ key: e.id, time: e.start, title: e.title, kind: e.kind === 'COUPLE' ? 'Do casal' : e.kind === 'HEALTH' ? 'Saúde' : 'Compromisso', dashed: false, color: EVENT_COLOR[e.kind], icon: EVENT_ICON[e.kind] })),
  ].sort((a, b) => a.time.localeCompare(b.time))
  if (items.length === 0) {
    return <p className="rounded-[18px] border border-dashed border-line-strong p-4 text-[14px] text-muted">Nada marcado nas próximas 4 horas.</p>
  }
  return (
    <ol className="relative flex flex-col gap-2 border-l border-line-strong pl-4">
      {items.map((i) => (
        <li key={i.key} className="relative">
          <span aria-hidden className="absolute top-3.5 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-line-strong bg-bg" />
          {/* hora numa coluna fixa; nome e tipo empilhados: sempre se lê no mesmo lugar */}
          <div className={cx('grid grid-cols-[3.25rem_auto_minmax(0,1fr)] items-center gap-2 rounded-[14px] bg-surface px-3 py-2', i.dashed ? 'ledger-dashed' : 'ledger-solid')}>
            <span className="font-data text-[14px] text-muted">{i.time}</span>
            <IdentityIcon color={i.color} icon={i.icon} size="sm" />
            <span className="min-w-0">
              <span className="block text-[15px] leading-snug font-semibold break-words text-ink">{i.title}</span>
              <span className="block text-[13px] text-muted">{i.kind}</span>
            </span>
          </div>
        </li>
      ))}
    </ol>
  )
}

/** Quantos cartões de "Para hoje" ficam à vista antes de recolher */
const FEED_VISIBLE = 1

/**
 * "Para hoje": mostra só o primeiro cartão e recolhe o resto em "Mais para hoje (N)". Conta o que os filhos
 * renderizaram de fato (cada cartão decide se aparece), sem duplicar as regras de cada um aqui.
 */
function TodayFeed({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState(0)
  const [open, setOpen] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setCount(el.children.length)
    update()
    const mo = new MutationObserver(update)
    mo.observe(el, { childList: true })
    return () => mo.disconnect()
  }, [])
  const hidden = Math.max(0, count - FEED_VISIBLE)
  return (
    <section aria-labelledby="para-hoje-title" className={count ? undefined : 'hidden'} data-testid="today-feed-section">
      <SectionHeader id="para-hoje-title" title="Para hoje" rest="· sem pressa" />
      <div ref={ref} id="para-hoje-lista" className={cx('flex flex-col gap-4', !open && '[&>*:nth-child(n+2)]:hidden')} data-testid="today-feed">
        {children}
      </div>
      {hidden > 0 ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="para-hoje-lista"
          data-testid="today-more"
          className="press hoverable mt-3 inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-[18px] bg-subtle px-3 font-display text-[15px] font-bold text-action"
        >
          {open ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}
          {open ? 'Mostrar menos' : `Mais para hoje (${hidden})`}
        </button>
      ) : null}
    </section>
  )
}
