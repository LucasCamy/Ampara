import { test as base, expect, type BrowserContext, type Page } from '@playwright/test'

/** Fixture: coleta erros de console/página e falha o teste se houver algum */
export const test = base.extend<{ errors: string[] }>({
  errors: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('console', (m) => {
      // 4xx esperados do Supabase simulado (senha errada, RLS recusando) não são bugs do app
      if (m.type() === 'error' && !m.location().url.startsWith('http://fake-supabase.test')) errors.push(m.text())
    })
    page.on('pageerror', (e) => errors.push(String(e)))
    await provide(errors)
    expect(errors, 'erros de console').toEqual([])
  },
})
export { expect }
export type { Page } from '@playwright/test'

/** Fixa o relógio local (America/Sao_Paulo) antes de carregar o app */
export async function at(page: Page, hhmm: string) {
  await page.clock.install({ time: new Date(`2026-11-05T${hhmm}:00-03:00`) })
}

const visible = (page: Page, ...ids: string[]) => page.locator(ids.map((id) => `[data-testid="${id}"]:visible`).join(', ')).first()

export const PASSWORDS = { A: 'cafe com pao na varanda', B: 'cha de hortela no jardim' } as const
const invites = new WeakMap<Page, string>()

const ready = (page: Page) =>
  expect(page.locator('[data-testid="setup-form"], [data-testid="login-form"], [data-testid="activate-form"], [data-testid="app"]').first()).toBeVisible({ timeout: 15_000 })

/** Primeiro uso: cria o espaço do casal (Lucas) e guarda o convite da parceira */
export async function setupCouple(page: Page) {
  await page.getByTestId('setup-name').fill('Lucas')
  await page.getByTestId('setup-password').fill(PASSWORDS.A)
  await page.getByTestId('setup-password2').fill(PASSWORDS.A)
  await page.getByTestId('setup-partner').fill('Namorada')
  await page.getByTestId('setup-submit').click()
  const code = (await page.getByTestId('invite-code').textContent({ timeout: 15_000 }))?.trim() ?? ''
  invites.set(page, code)
  await page.getByTestId('welcome-enter').click()
  await expect(page.getByTestId('app')).toBeVisible()
}

export async function open(page: Page, path = '/', opts: { tour?: boolean } = {}) {
  // a apresentação aparece uma vez por pessoa; os testes em geral começam como quem já viu
  if (!opts.tour) await page.addInitScript(() => ['A', 'B'].forEach((p) => localStorage.setItem(`ampara:tour:${p}`, 'done')))
  await page.goto(path)
  await ready(page)
  if (await page.getByTestId('setup-form').isVisible()) await setupCouple(page)
  await expect(page.getByTestId('app')).toBeVisible()
}

export const inviteOf = (page: Page) => invites.get(page) ?? ''

/** "Ajuda" fica sempre à vista; as outras capturas passam pelo botão "Anotar" */
export async function quick(page: Page, kind: 'task' | 'expense' | 'med' | 'sos') {
  if (kind === 'sos') return visible(page, 'dock-sos').click()
  await visible(page, 'dock-add').click()
  // dentro da gaveta aberta: a que está saindo ainda existe por instantes
  await page.getByTestId('sheet-add').getByTestId(`dock-${kind}`).click()
}

/** Captura livre (voz ou frase solta), dentro de "Anotar" */
export async function openCapture(page: Page) {
  await visible(page, 'dock-add').click()
  await page.getByTestId('sheet-add').getByTestId('quick-capture').click()
}

/** Menu "Você": pessoa, bateria, ajustes, tema e bloqueio */
export async function openMenu(page: Page) {
  if (!(await page.getByTestId('sheet-menu').count())) await visible(page, 'menu-open').click()
  await expect(page.getByTestId('sheet-menu')).toBeVisible()
}

export async function closeMenu(page: Page) {
  await page.getByTestId('sheet-menu').getByRole('button', { name: 'Fechar' }).click()
  await expect(page.getByTestId('sheet-menu')).toHaveCount(0)
}

/** Telas divididas em assuntos (Nós, Cuidados, Finanças) */
export const goSection = (page: Page, section: 'compras' | 'juntos' | 'datas' | 'remedios' | 'rotinas' | 'ciclo' | 'resumo' | 'gastos' | 'planos') =>
  page.getByTestId(`section-${section}`).click()

const ROOM_OF = { hoje: 'agora', agenda: 'agora', nos: 'nos', financas: 'nos', ideias: 'cabeca', rotinas: 'eu', ajustes: 'eu' } as const
const ROOM_SIZE = { agora: 2, nos: 2, cabeca: 1, eu: 2 } as const

/**
 * Computador: a barra lateral lista todas as telas. Celular: a barra de baixo tem as 4 salas e, dentro da sala,
 * um seletor com as telas dela (docs/10-redesign-visual.md).
 */
export async function goTab(page: Page, tab: 'hoje' | 'agenda' | 'nos' | 'rotinas' | 'financas' | 'ideias' | 'ajustes') {
  const side = page.locator(`[data-testid="side-${tab}"]:visible`)
  if (await side.count()) return side.click()
  const room = ROOM_OF[tab]
  await page.getByTestId(`room-${room}`).click()
  // o seletor da sala fica no topo, onde o aviso (toast) aparece por alguns segundos: o clique vai direto no botão
  if (ROOM_SIZE[room] > 1) await page.getByTestId(`nav-${tab}`).dispatchEvent('click')
}

/** Ajustes é dividido em grupos (Casal, Nuvem, Aparelho, Atalhos) */
export async function goSettings(page: Page, group: 'casal' | 'nuvem' | 'aparelho' | 'atalhos') {
  await goTab(page, 'ajustes')
  await page.getByTestId(`settings-group-${group}`).click()
  if (group !== 'aparelho') return
  // os assuntos abrem um por vez no app; o teste abre todos para alcançar qualquer controle
  await expect(page.getByTestId('fold-sobre')).toBeVisible()
  await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>('details[data-testid^="fold-"]').forEach((d) => {
    d.removeAttribute('name')
    d.open = true
  }))
}

/** Trocar de pessoa exige autenticar a outra pessoa (primeiro acesso usa o convite) */
export async function setViewer(page: Page, who: 'A' | 'B') {
  await openMenu(page)
  const radio = page.getByTestId('sheet-menu').getByTestId(`viewer-${who}`)
  if ((await radio.getAttribute('aria-checked')) === 'true') return closeMenu(page)
  await radio.click()
  await expect(page.getByTestId('app')).toHaveCount(0)
  await ready(page)
  if (await page.getByTestId('activate-form').isVisible()) {
    await page.getByTestId('activate-code').fill(inviteOf(page))
    await page.getByTestId('activate-password').fill(PASSWORDS[who])
    await page.getByTestId('activate-password2').fill(PASSWORDS[who])
    await page.getByTestId('activate-submit').click()
  } else {
    await page.getByTestId('login-password').fill(PASSWORDS[who])
    await page.getByTestId('login-submit').click()
  }
  await expect(page.getByTestId('app')).toBeVisible({ timeout: 15_000 })
  await expectViewer(page, who)
}

export async function expectViewer(page: Page, who: 'A' | 'B') {
  await openMenu(page)
  await expect(page.getByTestId('sheet-menu').getByTestId(`viewer-${who}`)).toHaveAttribute('aria-checked', 'true')
  await closeMenu(page)
}

export async function setEnergy(page: Page, level: 'FULL' | 'MEDIUM' | 'OVERLOAD') {
  await openMenu(page)
  await page.getByTestId('sheet-menu').getByTestId(`energy-${level}`).click()
  await closeMenu(page)
}

/** Cuidados: o estoque fica recolhido em "Estoque e rede de apoio" */
export async function openStock(page: Page) {
  const stock = page.getByTestId('med-stock')
  await expect(stock).toBeVisible()
  if ((await stock.getAttribute('open')) === null) await stock.locator('summary').click()
}

/** Ideias > Ideias > Lista */
export async function ideasList(page: Page) {
  await page.getByTestId('section-ideias').click()
  await page.getByTestId('ideas-view-esboco').click()
}

/** Os filtros das Ideias ficam recolhidos em "Filtrar" */
export async function openIdeaFilters(page: Page) {
  const filters = page.getByTestId('ideas-filters')
  if ((await filters.getAttribute('open')) === null) await filters.locator('summary').click()
}

export async function noHorizontalOverflow(page: Page) {
  const { overflow, culprits } = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    culprits: [...document.querySelectorAll('body *')]
      .filter((e) => e.getBoundingClientRect().right > window.innerWidth + 0.5)
      .slice(0, 5)
      .map((e) => `${e.tagName} "${(e.textContent ?? '').slice(0, 40)}" right=${Math.round(e.getBoundingClientRect().right)}`),
  }))
  expect(overflow, `overflow horizontal em px: ${culprits.join(' | ')}`).toBeLessThanOrEqual(0)
}

export async function shot(page: Page, name: string, project: string) {
  await page.waitForTimeout(350)
  await page.screenshot({ path: `test-results/screens/${project}/${name}.png`, fullPage: false })
}

/** Hoje: abre "Mais para hoje" quando há cartões recolhidos (até 3 ficam à vista) */
export async function showTodayFeed(page: Page) {
  const more = page.getByTestId('today-more')
  if ((await more.count()) && (await more.getAttribute('aria-expanded')) === 'false') await more.click()
}

/** Hoje no celular: abre "Depois, hoje" (próximas horas e sugestão); no computador já está aberto */
export async function openLater(page: Page) {
  const toggle = page.locator('[data-testid="later-toggle"]:visible')
  if ((await toggle.count()) && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
}

/** Quem já viu a apresentação (para páginas e aparelhos abertos sem o open()) */
export async function skipTour(target: Page | BrowserContext) {
  await target.addInitScript(() => ['A', 'B'].forEach((p) => localStorage.setItem(`ampara:tour:${p}`, 'done')))
}
