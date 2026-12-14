# 10 · Redesign visual do zero: "Uma coisa por vez"

Estado (2026-12-14): **aplicado na branch `redesign/uma-coisa-por-vez`** para validação.

O que entrou no código:
- Tokens novos (claro e escuro) em `src/styles/tokens.css`, com cores de sala (`--room-*`) e `--action-soft`.
- Fontes: Nunito (títulos, botões, controles, números) e Atkinson Hyperlegible (texto). Saíram Plus Jakarta Sans e
  JetBrains Mono. A opção de leitura "padrão" continua guardada como `jakarta` para não perder a escolha salva.
- Navegação em 4 salas (`src/features/shell/rooms.ts`): barra de baixo com Agora · Nós · [+] · Cabeça · Eu; dentro
  da sala, um seletor das telas dela (`nav-<aba>`). No computador, a barra lateral agrupa as telas por sala.
- Agora (Hoje): data em cima, progresso numa barra só, cartão principal na cor da sala com botões de 64 px, e
  "Depois, hoje" (próximas horas e sugestão) fechado no celular.
- Anotar: "Falar ou escrever solto" primeiro; os quatro tipos em blocos com a cor da sala de cada um.
- Primitivas (`Button`, `Segmented`, `ChoiceChips`, `TextField`, `SectionHeader`, `EmptyState`, gavetas) mais
  arredondadas, sem bordas onde o fundo já separa.
- Dinheiro: o "Encontro de contas" virou o cartão principal da sala Nós.
- Cabeça: quando há coisas soltas, um cartão "N coisas soltas · Separar agora" logo abaixo do campo de escrever.

- Pegando água: ao adiar o remédio, a tela inteira vira a contagem de 5 min (`WaterScreen`), com Tomei, Mais 5 minutos
  e Voltar ao app embaixo (longe do aviso de Desfazer, que fica no topo). Fechar não resolve a dose; ela some sozinha
  quando a dose é tomada ou pulada, inclusive em outro aparelho.

Ainda não entrou: Pedir apoio em telas grandes como no Figma (continua na gaveta atual, já com o visual novo) e a grade
de assuntos da sala Cabeça.

Figma: https://www.figma.com/design/Cl0axyemka5y0pxmYcvjCp
(página **Fundamentos**: princípios, cor, tipografia, componentes; página **Telas**: 6 telas em 390 px, tema claro).
Capturas: [fundamentos.png](redesign/fundamentos.png) · [telas-claro.png](redesign/telas-claro.png)

## Por que mudar

O visual atual é organizado, mas pede esforço: muitas seções por tela, muitos selos, bordas e caixas dentro
de caixas, oito áreas no menu e dados em fonte mono. Para quem tem TDAH, cada elemento a mais é uma decisão a
mais. A direção nova não reaproveita nada do layout atual; só mantém as regras de produto (captura rápida,
remédio em 2 estágios, apoio em 3 cliques, privacidade financeira).

Base: skill `ui-ux-pro-max` (estilo Minimalismo, densidade espaçosa, movimento sutil, par tipográfico suave).
A paleta sugerida pela skill (rosa e vermelho "romance") foi descartada: vermelho como acento compete com o
estado "atrasado" e aumenta a ansiedade. Ficou um índigo único como ação.

## Os seis princípios

1. **Uma coisa por vez.** A tela abre com só a próxima ação. O resto fica fechado em "Depois", com a contagem.
2. **Quatro salas, quatro cores.** Agora (pêssego), Nós (rosa), Cabeça (céu), Eu (menta). A cor diz onde você
   está; nunca diz o que fazer nem se deu certo.
3. **Um botão por cartão.** 64 px, largura toda, embaixo, na zona do polegar. A segunda opção vira texto.
4. **Letra grande e amiga.** Nunito nos títulos, Atkinson Hyperlegible no texto. Base 17 px.
5. **Capturar sem pensar.** O botão do meio da barra abre uma folha com uma pergunta só; o Ampara sugere onde guardar.
6. **Respiro no lugar de linhas.** Separar por espaço e fundo, não por bordas.

## Arquitetura nova (de 8 áreas para 4 salas)

| Sala | Junta o que hoje é | Abre mostrando |
|---|---|---|
| **Agora** | Hoje, Agenda, remédio do momento, pedidos recebidos | A próxima ação, depois um pedido do par, depois "Depois, hoje" fechado |
| **Nós** | Aba Nós, Finanças do casal, compras, datas e presentes | Um assunto por vez: Casa · Dinheiro · Datas |
| **Cabeça** | Ideias (segundo cérebro), caixa de entrada | Quantas coisas soltas existem e um botão "Separar agora" |
| **Eu** | Rotinas e cuidados, ciclo, finanças pessoais, ajustes | Cuidados de hoje; ajustes no fim |

Barra inferior: Agora · Nós · **[+] Capturar** · Cabeça · Eu.

## Tokens

| Papel | Claro | Escuro |
|---|---|---|
| Papel (fundo) | `#F7F3EC` | `#14121C` |
| Superfície | `#FFFFFF` | `#1E1B29` |
| Afundado | `#EFE9DF` | `#272335` |
| Tinta | `#1F1B2D` | `#F4F1EA` |
| Tinta suave | `#5F5A70` | `#B5B0C4` |
| Ação (único acento) | `#4338CA` | `#A5B4FC` |
| Ação suave | `#E9E7FB` | `#2C2A52` |
| Agora fill / marca | `#FFE4D2` / `#9A3F17` | `#4A2A1C` / `#FFB892` |
| Nós fill / marca | `#FBDDE7` / `#962B55` | `#47202F` / `#F9A8C6` |
| Cabeça fill / marca | `#DCE9F7` / `#1E5A8C` | `#1D3148` / `#9CC7F0` |
| Eu fill / marca | `#D6EFE7` / `#17614D` | `#173A31` / `#8FDCC3` |
| Feito / suave | `#1E7A46` / `#E3F4EA` | `#6EE7A0` / `#173826` |
| Atenção / suave | `#8A5300` / `#FCF1DC` | `#FBC46B` / `#3D2C10` |
| Atrasado / suave | `#B42318` / `#FCE9E7` | `#FDA29B` / `#45191A` |

Raios: controle 16, cartão 24, sala 32, pílula 999. Espaço: 4 · 8 · 12 · 16 · 24 · 32 · 48. Alvos: 48 mínimo, 64 ação principal.

Tipografia: Número 44/48 Nunito ExtraBold · Sala 34/40 · Cartão 26/32 · Seção 20/26 Nunito Bold ·
Corpo grande 19/28 e corpo 17/26 Atkinson Regular · Botão 18/24 Nunito Bold · Rótulo 15/20 Atkinson Bold ·
Navegação 13/16. Valores em R$ e horários usam Nunito com `tabular-nums` (sai a JetBrains Mono).

O contraste dos pares de texto ainda precisa ser conferido com cálculo (meta WCAG AA) antes de virar código.

## Telas desenhadas

1. **Agora**: cartão pêssego com a próxima ação (remédio atrasado 10 min, "Tomei agora" e "Estou pegando água"),
   pedido da Ana ("Topo" / "Hoje não dá"), "Depois, hoje" fechado.
2. **Capturar**: folha com "O que está na cabeça?", campo grande + microfone; o Ampara separa em 2 itens
   (compra do casal, tarefa de amanhã) com "Trocar" em cada.
3. **Remédio, 2º passo**: tela cheia "Pegando água" com contador 1:42, "Tomei" e "Mais 5 minutos".
4. **Pedir apoio 1 de 3**: três opções grandes (Faz comigo? · Assume por mim hoje? · Me lembra com carinho).
5. **Nós · Dinheiro**: total do mês do casal com barra, acerto ("Você deve R$ 86,40 para a Ana"), privacidade
   dos gastos pessoais.
6. **Cabeça**: caixa de entrada ("7 coisas soltas", "Separar agora") e assuntos em grade, com cadeado no privado.

Faltam no Figma: sala **Eu**, tema escuro desenhado (as variáveis já existem), estados vazios e o computador (1280 px).
O plano Starter do Figma limita chamadas da integração; essas telas entram na próxima rodada.

## Plano de migração (quando a direção for aprovada)

1. **Tokens**: reescrever `src/styles/tokens.css` com a tabela acima (claro e escuro); trocar fontes em
   `package.json` (`@fontsource/nunito`, `@fontsource/atkinson-hyperlegible`; sai Plus Jakarta e JetBrains Mono).
   Ajustar `scripts/check-tokens.mjs` se nomes mudarem.
2. **Primitivas**: `Button` (primário 64, secundário 56, texto), `StatusBadge` (mantém ícone + texto + cor + traço),
   `Card` por sala, `Sheet` de captura, nova `Nav` com 4 salas + capturar.
3. **Shell e rotas**: `src/features/shell` passa para 4 salas; Agenda, Rotinas, Ciclo e Finanças viram assuntos
   dentro das salas (sem apagar telas: só reorganizar entrada).
4. **Uma tela por vez**, na ordem de uso: Agora → Capturar → Remédio → Pedir apoio → Nós → Cabeça → Eu → Ajustes.
5. A cada tela: `npm run typecheck`, `npm run lint`, `npm test`, `node scripts/audit-responsive.mjs`,
   `npm run e2e:quick`; atualizar seletores do Playwright que dependem de texto.
6. Regras do `AGENTS.md` que mudam (precisam de revisão junto com o código): regra 2 (cores `--care-*` dão lugar às
   cores de sala), regra 4 (sai `font-data` mono; continua `tabular-nums`) e a estrutura de `features/` na seção Estrutura.
   As regras 3, 5, 6, 7, 8, 10, 11 e 13 continuam iguais.
