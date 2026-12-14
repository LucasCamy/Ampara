import { useEffect, useId, useMemo, useState } from 'react'
import { useIsDesktop } from '../../components/Sheet'
import { Button, Segmented, Title } from '../../components/ui'
import { ChevronDown, Inbox, MessageCircleQuestion, MessagesSquare, SlidersHorizontal } from 'lucide-react'
import { ui } from '../../store/ui'
import type { IdeaNature } from '../../domain/ideas'
import { IDEA_NATURES } from '../../domain/ideas'
import { buildIdeaTree, DEFAULT_FILTER, inboxOf, NATURE_LABEL, type IdeaFilter, type IdeaShow } from '../../domain/ideasView'
import { ensureIdeaAreas } from '../../store/ideaActions'
import { usePeople } from '../../store/hooks'
import { SectionTabs, useSection, type SectionOption } from '../shell/SectionTabs'
import { CaptureBox } from './CaptureBox'
import { useIdeaData } from './ideaUi'
import { InboxView } from './InboxView'
import { MapView } from './MapView'
import { OutlineView } from './OutlineView'

type View = 'esboco' | 'mapa'
type IdeaSection = 'escrever' | 'ideias' | 'caixa'

/** Ideias: soltar agora, ver com sentido depois (docs/08-ideias-segundo-cerebro.md). Só quem escreveu vê. */
export function IdeasScreen() {
  const { viewer } = usePeople()
  const desktop = useIsDesktop()
  const data = useIdeaData()
  const [view, setView] = useState<View | null>(null)
  const [filter, setFilter] = useState<IdeaFilter>(DEFAULT_FILTER)

  useEffect(() => ensureIdeaAreas(viewer), [viewer])

  const tree = useMemo(() => buildIdeaTree(data, viewer, filter), [data, viewer, filter])
  const inbox = useMemo(() => inboxOf(data, viewer), [data, viewer])
  // mapa por padrão em telas largas, esboço no celular
  const current: View = view ?? (desktop ? 'mapa' : 'esboco')
  const options: SectionOption<IdeaSection>[] = [
    { value: 'escrever', label: 'Escrever' },
    { value: 'ideias', label: 'Ideias' },
    { value: 'caixa', label: `Caixa (${inbox.count})`, testId: 'ideas-view-caixa', ariaLabel: `Caixa de entrada, ${inbox.count} ${inbox.count === 1 ? 'item' : 'itens'}` },
  ]
  const section = useSection('ideias', options)
  const filtered = filter.show !== DEFAULT_FILTER.show || filter.nature !== DEFAULT_FILTER.nature

  return (
    // o mapa usa a largura toda no computador; o resto fica numa coluna central
    <div className={section === 'ideias' && current === 'mapa' ? undefined : 'lg:mx-auto lg:max-w-[680px]'} data-testid="ideas-screen">
      <div className="mb-4">
        <Title anchor="Ideias" />
      </div>
      <SectionTabs tab="ideias" label="O que fazer nas Ideias" options={options} value={section} />

      {/* escondido em vez de desmontado: o que está sendo escrito não se perde ao espiar outro assunto */}
      <div className="flex flex-col gap-3" hidden={section !== 'escrever'}>
        <CaptureBox />
        {inbox.count > 0 ? (
          // o que ficou solto aparece como o próximo passo da sala, com um botão só
          <section className="hero p-5 sm:p-6" aria-labelledby="ideias-soltas" data-testid="ideas-inbox-hero">
            <p className="font-display room-mark flex items-center gap-2 text-[14px] font-extrabold tracking-[0.06em] uppercase">
              <Inbox size={18} aria-hidden /> Caixa de entrada
            </p>
            <h2 id="ideias-soltas" className="mt-2 text-[26px] leading-tight font-extrabold text-ink">
              <span className="font-data">{inbox.count}</span> {inbox.count === 1 ? 'coisa solta' : 'coisas soltas'}
            </h2>
            <p className="mt-1 text-[16px] text-ink/80">Separar leva poucos minutos. Uma de cada vez.</p>
            <Button block variant="primary" size="lg" className="mt-4" onClick={() => ui.setSection('ideias', 'caixa')} data-testid="ideas-inbox-go">Separar agora</Button>
          </section>
        ) : null}
        <Button block variant="secondary" icon={MessagesSquare} onClick={() => ui.openSheet('conversation')} data-testid="ideas-chat">Conversar sobre uma ideia</Button>
      </div>

      {section === 'ideias' ? (
        <div className="flex flex-col gap-4">
          <Button block variant="secondary" icon={MessageCircleQuestion} onClick={() => ui.openSheet('askIdeas')} data-testid="ideas-ask">Perguntar às minhas ideias</Button>
          <Segmented<View>
            label="Como ver suas ideias"
            value={current}
            onChange={setView}
            stretch
            options={[
              { value: 'esboco', label: 'Lista', testId: 'ideas-view-esboco' },
              { value: 'mapa', label: 'Mapa', testId: 'ideas-view-mapa' },
            ]}
          />
          <details className="group" data-testid="ideas-filters">
            <summary className="press hoverable flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-[18px] bg-subtle px-4 text-[15px] font-bold text-ink">
              <span className="flex min-w-0 items-center gap-2">
                <SlidersHorizontal size={16} aria-hidden className="shrink-0 text-muted" />
                {filtered ? 'Filtro ligado' : 'Filtrar'}
              </span>
              <ChevronDown size={16} aria-hidden className="shrink-0 text-muted group-open:rotate-180" />
            </summary>
            <div className="pt-3">
              <Filters filter={filter} onChange={setFilter} />
            </div>
          </details>
          {current === 'esboco' ? <OutlineView key={`${viewer}-${filter.show}-${filter.nature}`} tree={tree} /> : <MapView tree={tree} data={data} owner={viewer} />}
        </div>
      ) : null}

      {section === 'caixa' ? <InboxView inbox={inbox} /> : null}
    </div>
  )
}

function Filters({ filter, onChange }: { filter: IdeaFilter; onChange: (f: IdeaFilter) => void }) {
  const id = useId()
  const natures: (IdeaNature | 'TODAS')[] = ['TODAS', ...IDEA_NATURES]
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
        <Segmented<IdeaShow>
          label="Quais ideias mostrar"
          value={filter.show}
          onChange={(show) => onChange({ ...filter, show })}
          size="sm"
          fill
          options={[
            { value: 'ATIVAS', label: 'Ativas', testId: 'ideas-show-ativas' },
            { value: 'GUARDADAS', label: 'Guardadas', testId: 'ideas-show-guardadas' },
            { value: 'TODAS', label: 'Todas', testId: 'ideas-show-todas' },
          ]}
        />
      </div>
      <div className="sm:w-[220px]">
        <label htmlFor={`${id}-nature`} className="sr-only">Tipo de ideia</label>
        <select
          id={`${id}-nature`}
          value={filter.nature}
          onChange={(e) => onChange({ ...filter, nature: e.target.value as IdeaNature | 'TODAS' })}
          className="min-h-12 w-full rounded-[14px] border border-line-strong bg-surface px-3 text-[16px] text-ink"
          data-testid="ideas-nature"
        >
          {natures.map((n) => <option key={n} value={n}>{n === 'TODAS' ? 'Todos os tipos' : NATURE_LABEL[n]}</option>)}
        </select>
      </div>
    </div>
  )
}
