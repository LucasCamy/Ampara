import { firstName } from '../../domain/format'
import { ChevronDown, Ellipsis, HandHeart, Lightbulb, Package, Pill, Plus, Repeat, ShoppingCart } from 'lucide-react'
import { useMemo } from 'react'
import { DoseActions, DoseStatus, doseBorder } from '../../components/domain'
import { Button, cx, EditButton, EmptyState, OwnerTag, SectionHeader, StatusBadge, Switch, Title } from '../../components/ui'
import { careSummary } from '../../domain/care'
import { toDateKey } from '../../domain/dates'
import { formatClock } from '../../domain/format'
import { isLowStock, stockDaysLeft, stockLevel, stockRunsOutOn } from '../../domain/medication'
import { findMedicationItem } from '../../domain/shopping'
import { dosesFor, partnerSupportedDoses, type DoseItem } from '../../domain/today'
import type { Medication } from '../../domain/types'
import { restock, sendNudge, setPartnerSupport } from '../../store/actions'
import { useNow } from '../../store/clock'
import { useData } from '../../store/data'
import { toneOf, useIsSolo, usePeople } from '../../store/hooks'
import { addMedicationToShopping } from '../../store/shoppingActions'
import { ui } from '../../store/ui'
import { CycleSection } from '../cycle/CycleSection'
import { CareCard, CareGrid, WeekDots, WeekLegend } from './CareCard'
import { PACK_LATE_HINT, PackLine } from './PackInfo'
import { SectionTabs, useSection, type SectionOption } from '../shell/SectionTabs'

type CareSection = 'remedios' | 'rotinas' | 'ciclo'

const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export function RoutinesScreen() {
  const isSolo = useIsSolo()
  const now = useNow()
  const today = toDateKey(now)
  const { viewer, me, partner } = usePeople()
  const showCycle = me.enabledModules?.cycle ?? !isSolo
  const state = useData((s) => s)
  const options: SectionOption<CareSection>[] = [
    { value: 'remedios', label: 'Remédios' },
    { value: 'rotinas', label: 'Rotinas' },
    ...(showCycle ? [{ value: 'ciclo' as const, label: 'Ciclo' }] : []),
  ]
  const section = useSection('rotinas', options)

  const d = useMemo(() => {
    const doses = dosesFor(state, viewer, today, now)
    const meds = Object.values(state.meds)
    const lastDone = new Map<string, { by: string; at: string }>()
    for (const log of Object.values(state.medLogs)) {
      if (log.status !== 'TAKEN' || !log.takenAt) continue
      const prev = lastDone.get(log.medicationId)
      if (!prev || prev.at < log.takenAt) lastDone.set(log.medicationId, { by: log.confirmedBy ?? '', at: log.takenAt })
    }
    return {
      myDoses: doses.filter((x) => x.med.kind === 'MED'),
      routineDoses: doses.filter((x) => x.med.kind === 'ROUTINE'),
      myMeds: meds.filter((m) => m.ownerId === viewer && m.kind === 'MED'),
      routines: meds.filter((m) => m.ownerId === null),
      partnerDoses: partnerSupportedDoses(state, viewer, today, now),
      nudged: new Set(Object.values(state.nudges).filter((n) => n.from === viewer).map((n) => n.medicationLogId)),
      lastDone,
    }
  }, [state, viewer, today, now])

  return (
    <div className="lg:mx-auto lg:max-w-[680px]">
      <div className="mb-4">
        <Title anchor="Cuidados" />
      </div>
      <SectionTabs tab="rotinas" label="Assunto" options={options} value={section} />

      <div className="flex flex-col gap-6">
        {section === 'remedios' ? <section aria-labelledby="meds-hoje">
          <SectionHeader
            id="meds-hoje"
            title="Medicamentos de hoje"
            action={
              <Button size="sm" variant="quiet" icon={Plus} onClick={() => ui.openSheet('newMed')} data-testid="add-med">
                Novo remédio
              </Button>
            }
          />
          {d.myDoses.length === 0 ? (
            <EmptyState
              icon={Pill}
              title="Nenhum remédio hoje."
              text="Cadastre o primeiro: nome, dose e horário. A confirmação em dois estágios e o estoque já vêm prontos."
              action={
                <Button variant="primary" icon={Plus} onClick={() => ui.openSheet('newMed')} data-testid="add-med-empty">
                  Cadastrar remédio
                </Button>
              }
            />
          ) : (
            <div className="flex flex-col gap-3">
              <DaySummary doses={d.myDoses} done={['tomado', 'tomados']} />
              <CareGrid>
                {d.myDoses.map((dose) => (
                  <DoseCard key={dose.log.id} dose={dose} now={now} />
                ))}
              </CareGrid>
              <WeekLegend />
            </div>
          )}

        </section> : null}

          {section === 'rotinas' ? <section aria-labelledby="rotinas-casa">
            <SectionHeader
              id="rotinas-casa"
              title={isSolo ? 'Minhas rotinas' : 'Rotinas da casa'}
              rest={isSolo ? '· uma coisa por vez' : '· qualquer um confirma'}
              action={
                <Button size="sm" variant="quiet" icon={Plus} onClick={() => ui.openSheet('routine')} data-testid="add-routine">Nova rotina</Button>
              }
            />
            {d.routines.length === 0 ? (
              <EmptyState
                icon={Repeat}
                title={isSolo ? 'Nenhuma rotina ainda.' : 'Nenhuma rotina da casa.'}
                text={isSolo ? 'Beber água, tirar o lixo, regar as plantas. Comece por uma pequena rotina.' : 'Tirar o lixo, remédio do gato, regar as plantas: qualquer um confirma e o outro vê.'}
                action={
                  <Button variant="quiet" icon={Plus} onClick={() => ui.openSheet('routine')}>
                    Criar rotina
                  </Button>
                }
              />
            ) : null}
            {d.routines.length ? (
              <div className="flex flex-col gap-3">
                {d.routineDoses.length ? <DaySummary doses={d.routineDoses} done={['feita', 'feitas']} /> : null}
                <CareGrid>
                  {d.routines.map((m) => {
                    // com vários horários, o cartão mostra o primeiro que ainda falta
                    const own = d.routineDoses.filter((x) => x.med.id === m.id)
                    const dose = own.find((x) => x.view !== 'TAKEN' && x.view !== 'SKIPPED') ?? own.at(-1)
                    return <RoutineCard key={m.id} med={m} dose={dose} last={d.lastDone.get(m.id)} now={now} />
                  })}
                </CareGrid>
                <WeekLegend />
              </div>
            ) : null}
            <Button block size="sm" variant="ghost" icon={Lightbulb} className="mt-2" onClick={() => ui.openSheet('templates', { group: 'routines' })} data-testid="ideas-routines">Ideias prontas de rotina</Button>
          </section> : null}

          {section === 'remedios' && !isSolo ? <section aria-labelledby="rede-apoio">
            <SectionHeader id="rede-apoio" title={`Rede de apoio de ${firstName(partner.displayName)}`} rest="· só o que foi compartilhado" />
            {d.partnerDoses.length === 0 ? (
              <p className="rounded-[18px] border border-dashed border-line-strong p-4 text-[14px] text-muted">
                {firstName(partner.displayName)} não compartilhou nenhum remédio com a rede de apoio hoje.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {d.partnerDoses.map((dose) => (
                  <li key={dose.log.id} className={cx('card p-4', doseBorder(dose.view))} data-testid="partner-dose">
                    <p className="text-[15px] font-bold text-ink">
                      <span className="font-data">{dose.log.scheduledTime}</span> · {dose.med.name}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <DoseStatus dose={dose} now={now} />
                      {dose.view === 'LATE' ? (
                        d.nudged.has(dose.log.id) ? (
                          <StatusBadge kind="ok">Lembrete enviado</StatusBadge>
                        ) : (
                          <Button size="sm" variant="primary" icon={HandHeart} className="w-full sm:w-auto" onClick={() => sendNudge(dose.log.id, dose.med.name)}>
                            Mandar lembrete carinhoso
                          </Button>
                        )
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section> : null}

          {/* consulta de vez em quando: fica recolhido para não disputar atenção com a dose de agora */}
          {section === 'remedios' && d.myMeds.length ? (
            <details className="group" data-testid="med-stock">
              <summary className="press hoverable flex min-h-14 cursor-pointer list-none items-center justify-between gap-2 rounded-[18px] border border-line bg-surface px-4 text-[15px] font-semibold text-ink">
                <span className="flex min-w-0 items-center gap-2">
                  <Package size={18} aria-hidden className="shrink-0 text-muted" />
                  {isSolo ? 'Estoque dos seus remédios' : 'Estoque e rede de apoio'}
                </span>
                <ChevronDown size={18} aria-hidden className="shrink-0 text-muted group-open:rotate-180" />
              </summary>
              <ul className="mt-3 flex flex-col gap-3">
                {d.myMeds.map((m) => (
                  <MedSettings key={m.id} med={m} partnerName={firstName(partner.displayName)} />
                ))}
              </ul>
            </details>
          ) : null}

          {section === 'ciclo' ? <CycleSection /> : null}
      </div>
    </div>
  )
}

/** A próxima ação antes de tudo, depois quanto já foi */
function DaySummary({ doses, done }: { doses: DoseItem[]; done: [one: string, many: string] }) {
  const s = careSummary(doses)
  const next = s.next
  return (
    <div data-testid="care-summary" aria-live="polite">
      <p className="text-[18px] font-bold break-words text-ink">
        {next ? (
          <>
            {next.view === 'UPCOMING' ? 'Próximo: ' : 'Agora: '}
            {next.med.name}
            {next.view === 'UPCOMING' ? <span className="font-data"> às {next.log.scheduledTime}</span> : null}
          </>
        ) : (
          'Nada pendente por hoje'
        )}
      </p>
      <p className="text-[14px] text-muted">
        <span className="font-data">{s.done}</span> de <span className="font-data">{s.total}</span> {done[s.total === 1 ? 0 : 1]} hoje
      </p>
      <div aria-hidden className="mt-2 flex gap-1">
        {doses.map((x, i) => (
          <span key={x.log.id} className={cx('h-2 flex-1 rounded-full', i < s.done ? 'bg-ink' : 'border border-dashed border-line-strong')} />
        ))}
      </div>
    </div>
  )
}

const CORNER = 'press hoverable inline-flex h-11 w-11 items-center justify-center rounded-full'

function DoseCard({ dose, now }: { dose: DoseItem; now: Date }) {
  const { med, log, view } = dose
  const open = view !== 'TAKEN' && view !== 'SKIPPED'
  return (
    <CareCard
      med={med}
      time={log.scheduledTime}
      state={view}
      className={doseBorder(view)}
      testId="dose-card"
      action={
        open ? (
          <button type="button" className={CORNER} onClick={() => ui.openSheet('med', { dose: log.id })} aria-label={`Mais opções: ${med.name}`} data-testid="dose-more">
            <Ellipsis size={20} aria-hidden />
          </button>
        ) : null
      }
    >
      <div className="min-w-0">
        <p className="care-text text-[16px] leading-snug font-bold break-words text-ink">{med.name}</p>
        <p className="care-soft text-[13px] break-words text-muted">{med.dosage}</p>
      </div>
      {med.pack ? (
        <div className="rounded-[14px] bg-surface px-2 pb-2">
          <PackLine med={med} />
        </div>
      ) : null}
      <div>
        <DoseStatus dose={dose} now={now} />
      </div>
      <WeekDots med={med} times={[log.scheduledTime]} />
      {med.pack && view === 'LATE' ? (
        <p className="care-soft text-[13px] text-muted" data-testid="pack-late-hint">
          {PACK_LATE_HINT}
        </p>
      ) : null}
      <div className="mt-auto">
        <DoseActions dose={dose} stack />
      </div>
      {/* o estoque completo fica em "Estoque e rede de apoio"; aqui só o alerta de acabando */}
      {med.stockCount !== null && isLowStock(med) ? (
        <div className="rounded-[14px] bg-surface px-2 pb-2">
          <StockMeter med={med} compact />
        </div>
      ) : null}
    </CareCard>
  )
}

function RoutineCard({ med, dose, last, now }: { med: Medication; dose: DoseItem | undefined; last: { by: string; at: string } | undefined; now: Date }) {
  const isSolo = useIsSolo()
  const { viewer, profiles } = usePeople()
  const days = med.weekdays.length ? med.weekdays.map((w) => WEEK[w]).join(', ') : 'Todo dia'
  const low = med.stockCount !== null && isLowStock(med)
  const who = (id: string) => (id === viewer ? 'você' : firstName(profiles[id as 'A' | 'B']?.displayName))
  return (
    <CareCard
      med={med}
      time={dose?.log.scheduledTime ?? med.times[0] ?? ''}
      state={dose?.view ?? 'OFF'}
      className={dose ? doseBorder(dose.view) : 'ledger-solid'}
      testId="routine-card"
      action={<EditButton label={`Editar rotina ${med.name}`} onClick={() => ui.openSheet('routine', { id: med.id })} testId="routine-edit" />}
    >
      <p className="care-text text-[16px] leading-snug font-bold break-words text-ink">{med.name}</p>
      <div>{dose ? <DoseStatus dose={dose} now={now} /> : <p className="care-soft text-[13px] text-muted">Não é dia desta rotina.</p>}</div>
      <WeekDots med={med} times={med.times} />
      <div className="mt-auto flex flex-col gap-2">
        {dose ? <DoseActions dose={dose} stack /> : null}
        {low ? (
          <div className="rounded-[14px] bg-surface px-2 pb-2">
            <StockMeter med={med} compact />
          </div>
        ) : null}
        <details className="group rounded-[14px] bg-surface" data-testid="routine-details">
          <summary className="press flex min-h-11 cursor-pointer list-none items-center justify-between gap-1 px-2 text-[13px] font-semibold text-muted">
            Detalhes
            <ChevronDown size={16} aria-hidden className="shrink-0 group-open:rotate-180" />
          </summary>
          <div className="flex flex-col gap-1 px-2 pb-2">
            <p className="text-[13px] break-words text-muted">
              {days} · <span className="font-data">{med.times.join(', ')}</span> · {med.dosage}
            </p>
            {!isSolo && med.assignee ? <OwnerTag tone={toneOf(med.assignee)}>Responsável: {who(med.assignee)}</OwnerTag> : null}
            <p className="text-[13px] text-muted">
              {last ? (
                <>
                  Última vez: {who(last.by)}, às <span className="font-data">{formatClock(last.at)}</span>
                </>
              ) : (
                'Ainda sem registro'
              )}
            </p>
            {med.stockCount !== null && !low ? <StockMeter med={med} /> : null}
          </div>
        </details>
      </div>
    </CareCard>
  )
}

const STOCK_FILL = { ok: 'bg-ok', warn: 'bg-warn', low: 'bg-err' } as const

/** Estoque: quantidade, até quando dura e barra de nível. Um bloco de texto só (não quebra palavra a palavra). */
function StockMeter({ med, compact }: { med: Medication; compact?: boolean }) {
  const { viewer, me } = usePeople()
  const shopping = useData((s) => s.shoppingItems)
  const today = toDateKey(useNow())
  const low = isLowStock(med)
  const days = stockDaysLeft(med)
  const until = stockRunsOutOn(med, today)
  const level = stockLevel(med)
  const unit = med.stockUnit || (med.kind === 'ROUTINE' ? 'unidades' : 'comprimidos')
  const canShop = me.enabledModules?.shopping !== false && (med.ownerId === viewer || med.ownerId === null)
  const listed = findMedicationItem(Object.values(shopping), med.id)
  return (
    <div className={compact ? 'mt-3' : 'mt-2'} data-testid="stock-line">
      {low ? (
        <StatusBadge kind="late" className="mb-2">
          Estoque baixo · comprar ou pedir receita
        </StatusBadge>
      ) : null}
      <p className="flex items-start gap-2 text-[13px] text-muted">
        <Package size={15} aria-hidden className="mt-0.5 shrink-0" />
        <span className="min-w-0">
          <span className={cx('font-data font-semibold', low ? 'text-err' : 'text-ink')}>{med.stockCount}</span> {unit}
          {days !== null && until ? (
            <>
              {' · '}
              {days === 0 ? (
                'acaba hoje'
              ) : (
                <>
                  dá para uns {days} {days === 1 ? 'dia' : 'dias'} (até{' '}
                  <span className="font-data whitespace-nowrap">
                    {until.slice(8, 10)}/{until.slice(5, 7)}
                  </span>
                  )
                </>
              )}
            </>
          ) : null}
        </span>
      </p>
      {level && !compact ? (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-subtle" aria-hidden>
          <div className={cx('h-full rounded-full', STOCK_FILL[level.level])} style={{ width: `${Math.max(4, level.ratio * 100)}%` }} />
        </div>
      ) : null}
      {low && canShop ? (
        <div className="mt-3">
          {listed ? (
            <StatusBadge kind="pending">Reposição na lista de compras</StatusBadge>
          ) : (
            <Button size="sm" variant="quiet" icon={ShoppingCart} className="w-full sm:w-auto" onClick={() => addMedicationToShopping(med.id)} aria-label={`Pôr ${med.name} na lista de compras`} data-testid="stock-shop">
              Pôr na lista de compras
            </Button>
          )}
        </div>
      ) : null}
    </div>
  )
}

function MedSettings({ med, partnerName }: { med: Medication; partnerName: string }) {
  const isSolo = useIsSolo()
  return (
    <li className="card p-4" data-testid="med-settings" data-med={med.name}>
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 flex-1 text-[15px] font-bold break-words text-ink">{med.name}</p>
        {med.stockCount !== null ? (
          med.pack ? (
            <Button
              size="sm"
              variant="quiet"
              icon={Plus}
              onClick={() => restock(med.id, med.pack!.activeDays * med.times.length)}
              aria-label={`Repor uma cartela (${med.pack.activeDays} comprimidos) de ${med.name}`}
              className="shrink-0"
              data-testid="restock-pack"
            >
              1 cartela
            </Button>
          ) : (
            <Button size="sm" variant="quiet" icon={Plus} onClick={() => restock(med.id, 30)} aria-label={`Repor 30 unidades de ${med.name}`} className="shrink-0">
              Repor 30
            </Button>
          )
        ) : null}
        <EditButton label={`Editar remédio ${med.name}`} onClick={() => ui.openSheet('newMed', { id: med.id })} testId="med-edit" />
      </div>
      <p className="mt-0.5 text-[13px] text-muted">
        {med.dosage} · <span className="font-data">{med.times.join(', ')}</span>
      </p>
      <PackLine med={med} />
      {med.stockCount !== null ? <StockMeter med={med} /> : <p className="mt-1 text-[13px] text-muted">Sem controle de estoque.</p>}
      {!isSolo ? <div className="mt-3 border-t border-line pt-3">
        <Switch
          checked={med.notifyPartnerOnDelay}
          onChange={(v) => setPartnerSupport(med.id, v)}
          testId={`support-${med.name}`}
          label="Rede de apoio do par (+30 min)"
          description={`Se eu atrasar mais de ${med.delayMinutesThreshold} min, ${partnerName} recebe um aviso gentil.`}
        />
      </div> : null}
    </li>
  )
}
