import { Title } from '../../components/ui'
import { useIsSolo, usePeople } from '../../store/hooks'
import { SectionTabs, useSection, type SectionOption } from '../shell/SectionTabs'
import { DatesGiftsSection } from './DatesGiftsSection'
import { FocusSection } from './FocusSection'
import { ComfortSection } from './MoodSection'
import { ShoppingSection } from './ShoppingSection'

type UsSection = 'compras' | 'juntos' | 'datas'

/** "Nós": o que é da casa e do casal, um assunto por vez */
export function UsScreen() {
  const isSolo = useIsSolo()
  const { me } = usePeople()
  const shopping = me.enabledModules?.shopping !== false
  const options: SectionOption<UsSection>[] = [
    ...(shopping ? [{ value: 'compras' as const, label: 'Compras' }] : []),
    { value: 'juntos', label: isSolo ? 'Foco' : 'Juntos' },
    { value: 'datas', label: 'Datas' },
  ]
  const section = useSection('nos', options)
  return (
    <div data-testid="us-screen" className="lg:mx-auto lg:max-w-[680px]">
      <div className="mb-4">
        <Title anchor={isSolo ? 'Seu espaço' : 'Nós dois'} />
      </div>
      <SectionTabs tab="nos" label="Assunto" options={options} value={section} />
      <div className="flex min-w-0 flex-col gap-6">
        {section === 'compras' ? <ShoppingSection /> : null}
        {section === 'juntos' ? (
          <>
            <FocusSection />
            <ComfortSection />
          </>
        ) : null}
        {section === 'datas' ? <DatesGiftsSection /> : null}
      </div>
    </div>
  )
}
