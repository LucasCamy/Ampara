import { firstName } from '../../domain/format'
import { ArrowRightLeft, CircleCheck, CircleDashed, Eye, EyeOff, Gift, Lock, ReceiptText, User, Users } from 'lucide-react'
import { SectionTabs, useSection, type SectionOption } from '../shell/SectionTabs'
import { GoalsSection } from './GoalsSection'
import { RulesSection } from './RulesSection'
import { SpendingSummary } from './SpendingSummary'
import { SoloFinance } from './SoloFinance'
import { DueBadge, SeriesTag, TxHeader } from './TransactionParts'
import { useMemo, useState } from 'react'
import { CATEGORIES } from '../../components/categories'
import { Button, cx, EmptyState, MoneyText, OwnerTag, PeriodNav, SectionHeader, Segmented, StatusBadge, Switch, Title } from '../../components/ui'
import { dayOfMonth, monthName, parseDateKey, toDateKey } from '../../domain/dates'
import { computeCoupleBalance, coupleShareTotal, describeBalance, settlementPlan, shareOf, splitRuleLabel } from '../../domain/finance'
import { formatCents } from '../../domain/format'
import { personalTabView, visibleTransactions } from '../../domain/privacy'
import type { PartnerId } from '../../domain/types'
import { setSharePersonal, settleMonth } from '../../store/actions'
import { quickPay } from '../../store/financeActions'
import { isOverdue, monthTitle, shiftMonth } from '../../domain/ledger'
import { useNow } from '../../store/clock'
import { useData } from '../../store/data'
import { possessive, toneOf, useCouple, useIsSolo, usePeople } from '../../store/hooks'
import { ui } from '../../store/ui'

type FinTab = 'US' | 'MINE' | 'PARTNER'
type CoupleSection = 'resumo' | 'gastos' | 'planos'
const COUPLE_SECTIONS: SectionOption<CoupleSection>[] = [
  { value: 'resumo', label: 'Contas' },
  { value: 'gastos', label: 'Gastos' },
  { value: 'planos', label: 'Planos' },
]

export function FinanceScreen() {
  const now = useNow()
  const today = toDateKey(now)
  const current = today.slice(0, 7)
  const { partner } = usePeople()
  const isSolo = useIsSolo()
  const [tab, setTab] = useState<FinTab>('US')
  const [month, setMonth] = useState(current)
  const label = month === current ? monthName(today) : monthTitle(month, current)
  const step = (n: number) => setMonth((m) => (Math.abs(monthsFrom(current, shiftMonth(m, n))) <= 24 ? shiftMonth(m, n) : m))

  return (
    // contas do casal: uma coluna centralizada; as visões pessoais seguem em duas
    <div className={cx(!isSolo && tab === 'US' && 'lg:mx-auto lg:max-w-[680px]')}>
      <div className="mb-4">
        {/* título fixo: o mês fica só no seletor abaixo (trocar o mês no título mudava o tamanho e quebrava a linha) */}
        <Title anchor="Dinheiro" />
      </div>
      {/* de quem + qual mês: empilhados no celular, lado a lado no computador */}
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        {!isSolo ? (
          <div className="w-full lg:w-auto">
            <Segmented<FinTab>
              label="Escopo financeiro"
              value={tab}
              onChange={setTab}
              stretch
              options={[
                { value: 'US', label: 'Do casal (Nós)', shortLabel: 'Casal', icon: Users, testId: 'fin-US' },
                { value: 'MINE', label: 'Meu', icon: User, testId: 'fin-MINE' },
                { value: 'PARTNER', label: possessive(partner), icon: User, testId: 'fin-PARTNER' },
              ]}
            />
          </div>
        ) : null}
        <div className="flex w-full flex-wrap items-center justify-center gap-2 lg:w-[420px]" role="group" aria-label="Mês">
          <PeriodNav
            onPrev={() => step(-1)}
            onNext={() => step(1)}
            prevLabel="Mês anterior"
            nextLabel="Próximo mês"
            prevTestId="month-prev"
            nextTestId="month-next"
            labelTestId="month-label"
            label={monthTitle(month, '')}
          />
          {month !== current ? (
            <Button size="sm" variant="ghost" onClick={() => setMonth(current)} data-testid="month-today">
              Voltar para o mês atual
            </Button>
          ) : null}
        </div>
      </div>
      {isSolo ? <SoloFinance month={month} today={today} /> : (
        <>
          {tab === 'US' ? <CoupleTab month={month} monthLabel={label} isCurrent={month === current} today={today} /> : null}
          {tab === 'MINE' ? <PersonalTab month={month} owner="me" today={today} /> : null}
          {tab === 'PARTNER' ? <PersonalTab month={month} owner="partner" today={today} /> : null}
        </>
      )}
    </div>
  )
}

function CoupleTab({ month, monthLabel, isCurrent, today }: { month: string; monthLabel: string; isCurrent: boolean; today: string }) {
  const { viewer, partner, partnerId, profiles } = usePeople()
  const couple = useCouple()
  const txMap = useData((s) => s.transactions)
  const d = useMemo(() => {
    const all = visibleTransactions(Object.values(txMap), viewer, profiles)
    const couples = all.filter((t) => t.scope === 'COUPLE' && t.competenceDate.slice(0, 7) === month)
    const balance = computeCoupleBalance(all, month)
    return {
      balance,
      predicted: couples.filter((t) => t.type === 'EXPENSE' && t.status === 'PREDICTED_DASHED').sort((a, b) => a.competenceDate.localeCompare(b.competenceDate)),
      confirmed: couples.filter((t) => t.type === 'EXPENSE' && t.status === 'CONFIRMED_SOLID').sort((a, b) => b.competenceDate.localeCompare(a.competenceDate)),
      settlements: couples.filter((t) => t.type === 'SETTLEMENT'),
      myShare: coupleShareTotal(all, viewer, month),
    }
  }, [txMap, month, viewer, profiles])
  const coupleTx = useMemo(() => visibleTransactions(Object.values(txMap), viewer, profiles).filter((t) => t.scope === 'COUPLE'), [txMap, viewer, profiles])
  const section = useSection('financas', COUPLE_SECTIONS)
  const plan = settlementPlan(d.balance.netCents)
  const sentence = describeBalance(d.balance.netCents, viewer, profiles, monthLabel)
  const lastDay = new Date(parseDateKey(`${month}-01`).getFullYear(), parseDateKey(`${month}-01`).getMonth() + 1, 0).getDate()

  return (
    <div>
      <SectionTabs tab="financas" label="Assunto das contas do casal" options={COUPLE_SECTIONS} value={section} />
      <div className="flex min-w-0 flex-col gap-6">
      {section === 'resumo' ? <>
      <section className={cx('hero p-5 sm:p-7', plan ? '' : 'ledger-ok')} aria-labelledby="encontro" data-testid="balance-card">
        <p id="encontro" className="font-display room-mark text-[14px] font-extrabold tracking-[0.06em] uppercase">
          Encontro de contas · {monthLabel}
        </p>
        <p className="font-display mt-3 text-[24px] leading-snug font-extrabold text-ink" data-testid="balance-sentence">
          <MoneyText>{sentence}</MoneyText>
        </p>
        <dl className="mt-4 flex flex-col gap-2">
          <div className="ledger-solid flex items-center justify-between gap-3 rounded-[16px] bg-surface px-3 py-2.5">
            <dt className="flex min-w-0 items-center gap-2 text-[14px] text-ink">
              <CircleCheck size={17} aria-hidden className="text-ok" /> Realizado do casal ({d.balance.confirmedCount} gastos)
            </dt>
            <dd className="font-data shrink-0 text-[15px] font-semibold whitespace-nowrap text-ink">{formatCents(d.balance.confirmedTotalCents)}</dd>
          </div>
          <div className="ledger-dashed flex items-center justify-between gap-3 rounded-[16px] bg-surface px-3 py-2.5">
            <dt className="flex min-w-0 items-center gap-2 text-[14px] text-ink">
              <CircleDashed size={17} aria-hidden className="text-warn" /> Previsto até dia {lastDay}
            </dt>
            <dd className="font-data shrink-0 text-[15px] font-semibold whitespace-nowrap text-ink">+ {formatCents(d.balance.predictedTotalCents)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3 px-3 pt-1">
            <dt className="min-w-0 text-[13px] text-muted">Sua parte no realizado deste mês</dt>
            <dd className="font-data shrink-0 text-[14px] whitespace-nowrap text-ink">{formatCents(d.myShare)}</dd>
          </div>
        </dl>
        <div className="mt-5">
          {plan ? (
            <Button block variant="primary" size="lg" icon={ArrowRightLeft} onClick={() => settleMonth(month)} data-testid="settle">
              Registrar acerto de {formatCents(plan.amountCents)}
            </Button>
          ) : (
            <StatusBadge kind="ok">Saldo zerado · nada a acertar</StatusBadge>
          )}
          <p className="mt-2 text-[13px] text-muted">
            Divisão padrão: {couple.splitMode === 'PROPORTIONAL' ? splitRuleLabel('PROPORTIONAL', couple.ratioABps) : 'Divisão 50/50'}. Ajuste em Ajustes.
          </p>
        </div>
      </section>
        <section aria-labelledby="previstos">
          <SectionHeader id="previstos" title="Contas a pagar" rest={d.predicted.some((t) => isOverdue(t, today)) ? '· tem vencida' : '· tracejado até a baixa'} />
          {d.predicted.length === 0 ? (
            <p className="rounded-[18px] border border-dashed border-line-strong p-4 text-[14px] text-muted">{isCurrent ? 'Nenhuma conta a pagar no resto do mês.' : 'Nenhuma conta a pagar neste mês.'}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {d.predicted.map((t) => (
                <li key={t.id} className={cx('rounded-[18px] bg-surface p-3', isOverdue(t, today) ? 'ledger-err' : 'ledger-dashed')} data-testid="predicted-row" data-title={t.description}>
                  <TxHeader tx={t} />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <DueBadge tx={t} today={today} />
                    <SeriesTag tx={t} />
                    <span className="text-[13px] text-muted">{splitRuleLabel(t.splitRule, couple.ratioABps)}</span>
                  </div>
                  {/* a ação mais comum na largura toda; as outras duas lado a lado */}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button block size="sm" variant="quiet" icon={CircleCheck} className="col-span-2" onClick={() => quickPay(t.id, viewer)} data-testid="pay-me">
                      Eu paguei
                    </Button>
                    <Button block size="sm" variant="secondary" onClick={() => quickPay(t.id, partnerId)}>
                      {firstName(partner.displayName)} pagou
                    </Button>
                    <Button block size="sm" variant="secondary" onClick={() => ui.openSheet('pay', { id: t.id })} data-testid="pay-other">
                      Outro valor
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        </> : null}

        {section === 'gastos' ? <>
        <section aria-labelledby="lancamentos">
          <SectionHeader
            id="lancamentos"
            title="Lançamentos do casal"
            rest="· realizado"
            action={
              <Button size="sm" variant="quiet" icon={ReceiptText} onClick={() => ui.openSheet('expense', { scope: 'COUPLE' })}>
                Novo gasto
              </Button>
            }
          />
          {d.confirmed.length === 0 && d.settlements.length === 0 ? (
            <EmptyState icon={ReceiptText} title="Nenhum gasto do casal ainda." text="Toque em Anotar e escolha Gasto." />
          ) : (
            <ul className="flex flex-col gap-2" data-testid="couple-list">
              {d.confirmed.map((t) => {
                const other = t.paidBy === 'A' ? 'B' : 'A'
                return (
                  <li key={t.id} className="ledger-solid rounded-[18px] bg-surface p-3" data-testid="couple-row" data-title={t.description}>
                    <TxHeader tx={t} />
                    <SeriesTag tx={t} />
                    <p className="mt-1 text-[13px] text-muted">
                      Pago por {t.paidBy === viewer ? 'você' : firstName(profiles[t.paidBy].displayName)} · {splitRuleLabel(t.splitRule, couple.ratioABps)} · parte{' '}
                      {other === viewer ? 'sua' : `de ${firstName(profiles[other].displayName)}`}: <span className="font-data whitespace-nowrap text-ink">{formatCents(shareOf(t, other))}</span>
                    </p>
                  </li>
                )
              })}
              {d.settlements.map((t) => (
                <li key={t.id} className="ledger-ok rounded-[18px] bg-ok-soft p-3">
                  <p className="flex items-center justify-between gap-2 text-[15px] font-semibold text-ink">
                    <span className="flex items-center gap-2">
                      <ArrowRightLeft size={17} aria-hidden className="text-ok" /> Acerto registrado
                    </span>
                    <span className="font-data shrink-0 whitespace-nowrap">{formatCents(t.amountCents)}</span>
                  </p>
                  <p className="text-[13px] text-muted">
                    {t.paidBy === viewer ? 'Você' : firstName(profiles[t.paidBy].displayName)} transferiu em {dayOfMonth(t.competenceDate)}/{t.competenceDate.slice(5, 7)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <SpendingSummary transactions={coupleTx} month={month} current={today.slice(0, 7)} tone="us" whose="do casal" testId="spend-couple" />
        </> : null}

        {section === 'planos' ? <>
        <RulesSection scope="COUPLE" />

        <GoalsSection />
        </> : null}
      </div>
    </div>
  )
}

const monthsFrom = (a: string, b: string) => {
  const [ya, ma] = a.split('-').map(Number)
  const [yb, mb] = b.split('-').map(Number)
  return (yb! - ya!) * 12 + (mb! - ma!)
}

function PersonalTab({ month, owner, today }: { month: string; owner: 'me' | 'partner'; today: string }) {
  const { viewer, partnerId, me, partner, profiles } = usePeople()
  const txMap = useData((s) => s.transactions)
  const ownerId: PartnerId = owner === 'me' ? viewer : partnerId
  const view = useMemo(() => personalTabView(Object.values(txMap), ownerId, viewer, profiles, month), [txMap, ownerId, viewer, profiles, month])
  // resumo: só o que quem está vendo pode ver (presentes do par nunca entram)
  const ownTx = useMemo(
    () => visibleTransactions(Object.values(txMap), viewer, profiles).filter((t) => t.scope === 'PERSONAL' && t.createdBy === ownerId),
    [txMap, viewer, profiles, ownerId],
  )

  if (view.status === 'closed') {
    return (
      <div data-testid="personal-closed" className="module flex flex-col items-center px-6 py-10 text-center">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-subtle text-muted">
          <Lock size={26} aria-hidden />
        </span>
        <p className="mt-4 text-[18px] font-bold text-ink">Visão pessoal fechada no momento.</p>
        <p className="mt-1 max-w-[42ch] text-[15px] text-muted">
          {view.ownerName} preferiu manter os gastos pessoais só para si agora. Os gastos do casal seguem visíveis na aba Nós.
        </p>
      </div>
    )
  }

  const items = view.items
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
      <div className="flex flex-col gap-4">
        {view.status === 'own' ? (
          <section className="module p-4 sm:p-5" aria-label="Transparência mútua">
            <Switch
              checked={me.sharePersonalFinances}
              onChange={setSharePersonal}
              testId="share-toggle"
              label={
                <span className="inline-flex items-center gap-2">
                  {me.sharePersonalFinances ? <Eye size={18} aria-hidden className="text-action" /> : <EyeOff size={18} aria-hidden className="text-muted" />}
                  Permitir que {firstName(partner.displayName)} veja meus gastos pessoais
                </span>
              }
              description={
                me.sharePersonalFinances
                  ? 'Ativado: leitura apenas. Presentes e surpresas continuam ocultos.'
                  : 'Desativado: só os gastos do casal ficam visíveis.'
              }
            />
          </section>
        ) : (
          <StatusBadge kind="ok" className="self-start">
            {view.ownerName} liberou a leitura · somente leitura
          </StatusBadge>
        )}
        <section className="module p-4 sm:p-5" data-testid="personal-total">
          <p className="text-[12px] font-bold text-muted">
            {view.status === 'own' ? 'Meus gastos pessoais' : `Gastos pessoais de ${view.ownerName}`}
          </p>
          <p className="font-data mt-2 text-[28px] font-semibold whitespace-nowrap text-ink">{formatCents(view.totalCents)}</p>
          <p className="text-[13px] text-muted">pagos neste mês, fora a parte no casal</p>
          {view.status === 'readonly' ? <p className="mt-2 text-[12px] text-muted">O total pode incluir itens reservados.</p> : null}
        </section>
        <SpendingSummary
          transactions={ownTx}
          month={month}
          current={today.slice(0, 7)}
          tone={ownerId === 'A' ? 'a' : 'b'}
          whose={view.status === 'own' ? 'seus' : `de ${view.ownerName}`}
          testId="spend-personal"
        />
        {view.status === 'own' ? <RulesSection scope="PERSONAL" /> : null}
      </div>

      <section aria-labelledby="pessoais">
        <SectionHeader
          id="pessoais"
          title="Lançamentos"
          rest={view.status === 'own' ? '· só seus' : '· somente leitura'}
          action={
            view.status === 'own' ? (
              <Button size="sm" variant="quiet" icon={ReceiptText} onClick={() => ui.openSheet('expense', { scope: 'PERSONAL' })}>
                Novo gasto
              </Button>
            ) : undefined
          }
        />
        {items.length === 0 ? (
          <EmptyState icon={ReceiptText} title="Nenhum lançamento pessoal neste mês." text="Os gastos que forem só seus aparecem aqui." />
        ) : (
          <ul className="flex flex-col gap-2" data-testid="personal-list">
            {items.map((t) => (
              <li
                key={t.id}
                data-testid="personal-row"
                data-title={t.description}
                className={cx('rounded-[18px] bg-surface p-3', isOverdue(t, today) ? 'ledger-err' : t.status === 'PREDICTED_DASHED' ? 'ledger-dashed' : 'ledger-solid')}
              >
                <TxHeader tx={t} readOnly={view.status !== 'own'} />
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <OwnerTag tone={toneOf(ownerId)}>{owner === 'me' ? 'Meu' : possessive(partner)}</OwnerTag>
                  <span className="text-[13px] text-muted">{CATEGORIES[t.category].label}</span>
                  <span className="font-data text-[12px] text-muted">
                    {dayOfMonth(t.competenceDate)}/{t.competenceDate.slice(5, 7)}
                  </span>
                  {t.status === 'PREDICTED_DASHED' ? <DueBadge tx={t} today={today} /> : null}
                  <SeriesTag tx={t} />
                  {t.isSecretGift ? (
                    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-couple">
                      <Gift size={13} aria-hidden /> Presente · oculto para {firstName(partner.displayName)}
                    </span>
                  ) : null}
                </div>
                {view.status === 'own' && t.status === 'PREDICTED_DASHED' ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" variant="quiet" icon={CircleCheck} className="grow basis-[120px]" onClick={() => quickPay(t.id, viewer)} data-testid="pay-me">
                      Paguei
                    </Button>
                    <Button size="sm" variant="secondary" className="grow basis-[120px]" onClick={() => ui.openSheet('pay', { id: t.id })}>
                      Outro valor
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
