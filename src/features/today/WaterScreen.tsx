import { Check, Clock, GlassWater, X } from 'lucide-react'
import { useEffect } from 'react'
import { Button } from '../../components/ui'
import { formatDuration } from '../../domain/format'
import { SNOOZE_MS } from '../../domain/medication'
import { snoozeDose, takeDose } from '../../store/actions'
import { useSecondNow } from '../../store/clock'
import { useData } from '../../store/data'
import { ui, useUi } from '../../store/ui'

const R = 104
const CIRC = 2 * Math.PI * R

/**
 * "Pegando água" em tela cheia (2º estágio do remédio): depois de adiar 5 min, a tela inteira vira o copo de água.
 * Some sozinha quando a dose é confirmada ou pulada; "Voltar ao app" só fecha a tela (a dose continua adiada e o aviso volta).
 */
export function WaterScreen() {
  const id = useUi((s) => s.water)
  const log = useData((s) => (id ? s.medLogs[id] : undefined))
  const med = useData((s) => (log ? s.meds[log.medicationId] : undefined))
  const open = Boolean(id && log && med && log.status !== 'TAKEN' && log.status !== 'SKIPPED')

  // dose resolvida (inclusive por outro aparelho ou pelo Desfazer): a tela não tem mais o que mostrar
  useEffect(() => {
    if (id && !open) ui.closeWater()
  }, [id, open])

  if (!open || !log || !med) return null
  return <WaterView key={id} medName={med.name} dosage={med.dosage} medId={med.id} date={log.scheduledDate} time={log.scheduledTime} until={log.snoozeUntil} />
}

function WaterView({ medName, dosage, medId, date, time, until }: { medName: string; dosage: string; medId: string; date: string; time: string; until: string | null }) {
  const now = useSecondNow()
  const left = until ? Math.max(0, new Date(until).getTime() - now) : 0
  const done = left === 0
  const ratio = Math.min(1, left / SNOOZE_MS)

  useEffect(() => {
    document.querySelector<HTMLButtonElement>('[data-testid="water-take"]')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') ui.closeWater()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="water-title"
      data-room="agora"
      data-testid="water-screen"
      className="room-fill safe-top safe-bottom fixed inset-0 z-[55] flex flex-col overflow-y-auto"
    >
      <div className="mx-auto flex w-full max-w-[520px] flex-1 flex-col px-6 pt-6 pb-6">
        <div className="flex flex-1 flex-col items-center justify-center gap-5 py-6 text-center">
          <p className="font-display room-mark text-[14px] font-extrabold tracking-[0.06em] uppercase">
            {medName} · <span className="font-data">{time}</span>
          </p>
          <h2 id="water-title" className="text-[34px] leading-tight font-extrabold tracking-[-0.01em] text-ink">
            {done ? 'Voltou com a água?' : 'Pegando água'}
          </h2>

          <div className="relative h-[240px] w-[240px]" data-status="snooze">
            <svg viewBox="0 0 240 240" className="h-full w-full -rotate-90" aria-hidden>
              <circle cx="120" cy="120" r={R} fill="none" strokeWidth="16" className="stroke-surface" />
              <circle
                cx="120"
                cy="120"
                r={R}
                fill="none"
                strokeWidth="16"
                strokeLinecap="round"
                strokeDasharray={CIRC}
                strokeDashoffset={CIRC * (1 - ratio)}
                className="room-ring"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
              <GlassWater size={30} aria-hidden className="room-mark" />
              <span className="font-data text-[46px] leading-none text-ink" role="timer" aria-live="off" data-testid="water-countdown">
                {formatDuration(left)}
              </span>
              <span className="text-[15px] text-ink/80">{done ? 'o tempo acabou' : 'para voltar'}</span>
            </div>
          </div>

          <p className="max-w-[32ch] text-[18px] leading-relaxed text-ink">
            {done
              ? `Hora de tomar ${dosage ? `${dosage} de ` : ''}${medName}. Se ainda não deu, mais 5 minutos.`
              : 'Quando voltar com o copo, toque em Tomei. Se a cabeça for para outro lugar, eu chamo de novo.'}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Button block variant="primary" size="lg" icon={Check} data-testid="water-take" onClick={() => takeDose(medId, date, time)}>
            Tomei
          </Button>
          <Button block variant="secondary" size="lg" icon={Clock} data-testid="water-more" onClick={() => snoozeDose(medId, date, time)}>
            Mais 5 minutos
          </Button>
          {/* embaixo, longe do aviso de Desfazer que aparece no topo */}
          <button
            type="button"
            onClick={() => ui.closeWater()}
            data-testid="water-close"
            className="press mt-1 inline-flex min-h-12 items-center justify-center gap-2 self-center rounded-full px-5 font-display text-[16px] font-bold text-ink"
          >
            <X size={18} aria-hidden /> Voltar ao app
          </button>
        </div>
      </div>
    </div>
  )
}
