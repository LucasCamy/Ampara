import { Segmented } from '../../components/ui'
import { ui, useUi, type Tab } from '../../store/ui'

export interface SectionOption<T extends string> {
  value: T
  label: string
  ariaLabel?: string
  testId?: string
}

/** Assunto aberto numa tela: o primeiro da lista até a pessoa escolher outro (ou se o escolhido deixou de existir) */
export function useSection<T extends string>(tab: Tab, options: SectionOption<T>[]): T {
  const chosen = useUi((s) => s.sections?.[tab])
  return options.find((o) => o.value === chosen)?.value ?? options[0]!.value
}

/** "Um assunto por vez": divide uma tela longa em partes que cabem na cabeça */
export function SectionTabs<T extends string>({ tab, label, options, value }: { tab: Tab; label: string; options: SectionOption<T>[]; value: T }) {
  if (options.length < 2) return null
  return (
    <div className="mb-5">
      <Segmented<T>
        label={label}
        value={value}
        onChange={(v) => ui.setSection(tab, v)}
        fill
        options={options.map((o) => ({ value: o.value, label: o.label, ariaLabel: o.ariaLabel, testId: o.testId ?? `section-${o.value}` }))}
      />
    </div>
  )
}
