# Guia de Erros, Diagnóstico e Boas Práticas em Animações SVG

Este guia consolida as lições técnicas da arquitetura de animações ortogonais (`b5b6212`) e da expansão de 28 exercícios com auditoria visual em 3 rodadas (`a4407d8`), servindo como referência obrigatória antes de criar ou editar exercícios em `src/data/animations/` e `src/components/exercises/ExerciseExecutionScene.tsx`.

---

## 1. Contexto e Evolução Arquitetural (`b5b6212` → `a4407d8`)

A engine de execução combina duas câmeras sincronizadas no `viewBox 0 0 320 220` (solo padrão em `y = 190`, pés apoiados em `y = 188`), acopladas em 3D por `src/data/animations/executionGeometry.ts`:

- **Padrão base (`b5b6212`)**: introduziu `executionPose` (com `solveHinge` e `chain`), `pallofPlan`, `ropeRing`, `dumbbellAxis`, o componente `ProjectedDumbbell.tsx`, os critérios de [`criterios-animacoes.md`](./criterios-animacoes.md) e a suíte `tests/executionScenes.test.ts` (validação em 101 amostras `t ∈ [0..1]`).
- **Expansão declarativa (`a4407d8`)**: substituiu listas *hardcoded* de `exerciseId` na engine por propriedades declarativas em `ExerciseAnimationSpec` (`src/data/animations/types.ts`):
  - `freeArms`, `freeLegs`, `overheadSymmetric`, `neutralDumbbellAxis`, `activeSide`, `loadBetweenLegs`, `isometric`;
  - `side.wristAngleDeg` e `side.spineArch` (`ScalarKeyframe`);
  - `apparatusConfig.cableHand: 'center'`, `apparatusConfig.cableFoot`, `apparatusConfig.inclineBack`;
  - novos presets (`pullup-bar`, `dip-machine`, `step-box`, `single-calf-step`) e `load: 'dumbbell-shared-front'`, além de suporte a `endOn: 'prone'` com `projection: 'top'` em `ExerciseExecutionScene.tsx`.

### Resumo da Auditoria Visual (28 exercícios · 56 faixas × 5 quadros)

| Etapa | Aprovados | Reprovados / Incompletos | Principais causas |
| :--- | :---: | :---: | :--- |
| Pré-auditoria (Vitest + SSR) | — | 2 testes + erro SSR | `solveHinge` colinear (`ex-gato-camelo`), razão perna/tronco (`ex-curl-up-mcgill`), casing `D:` vs `d:` no Windows, Chrome sem `--user-data-dir` |
| Rodada 1 (Críticos A e B) | 12 / 28 | 16 / 28 | 4 truncamentos por `--window-size` no Chrome + 12 defeitos visuais (cabo, destaque bilateral/invertido, profundidade, *foreshortening*, `solveHinge`) |
| Rodada 2 (Críticos A e B) | 24 / 28 | 4 / 28 | Encosto traseiro em `chest-supported-row`, tangência de cabo + inversão de rotação externa, orientação da torre na abdução, lado ativo/degrau na panturrilha |
| Rodada 3 (Final) | **28 / 28** | **0 / 28** | 100% aprovados nos 12 pontos visuais; 1 erro de tipagem (`glute-med` vs `ActiveBodyRegion`) capturado no `tsc -b` final |

---

## 2. Catálogo Completo de Erros por Categoria

### Categoria 1 — Geometria 3D, cadeia cinemática e proporções anatômicas

#### 1.1 `ex-gato-camelo` — Colinearidade e alteração de comprimento rígido em `solveHinge`
- **Exercício / Componente afetado:** `ex-gato-camelo` (`src/data/animations/shouldersCoreMobilityExtra.ts` + `src/data/animations/executionGeometry.ts:solveHinge`).
- **Erro / Sintoma observado:** Pré-rodada 1 (`tests/executionScenes.test.ts` — *conserva os segmentos e mantém as juntas no quadro em 101 posições*): `AssertionError: ex-gato-camelo: expected 3 to be less than 0.01`.
- **Causa raiz técnica:** Com `freeArms` falso (cadeia fechada), `shoulder (198, 124)`, `nearElbow (198, 151)` e `nearHand (198, 178)` formavam uma linha vertical colinear (`normalLength < 1e-6`), fazendo `solveHinge` retornar `center` sem plano de dobra definido. Ao mesmo tempo, `shoulder.y` (`124 → 130`) e `hip.y` (`128 → 132`) desciam contra mãos e joelhos fixos, encurtando o alcance `shoulder→hand` (`54 → 48`) e variando a distância `hip→knee` em 3–4 px.
- **Solução exata aplicada:** Fixar `shoulder.y = 126` e `hip.y = 130` em `start`, `mid` e `end` (mantendo constantes as distâncias ombro–mão e quadril–joelho), deslocar levemente o hint dos cotovelos (`farElbow.x = 195`, `nearElbow.x = 197`) para garantir `normalLength > 0`, e expressar a flexão/extensão toracolombar exclusivamente via `side.spineArch: { start: 11, mid: 1, end: -7 }` combinado à mobilidade de `head` e `neck`.
- **Regra preventiva:** Em cadeia fechada (`solveHinge`), nunca definir membros colineares com variação de alcance `root→tip`; em exercícios de mobilidade de coluna com apoios fixos no solo, manter ombros e quadris com distância constante aos apoios e animar a curvatura dorsal via `spineArch`.

#### 1.2 `ex-suspensao-barra` — Microdeslocamento escapular amplificado em dobra de cotovelo pelo `solveHinge`
- **Exercício / Componente afetado:** `ex-suspensao-barra` (`src/data/animations/forearmsArmsExtra.ts` + `src/data/animations/executionGeometry.ts:solveHinge`).
- **Erro / Sintoma observado:** Rodada 1 (Crítico A) — `vista lateral` e `vista frontal` (50%, 75%, 100%): em vez de suspensão com cotovelos estendidos do repouso passivo (0%) à depressão escapular (100%), os cotovelos dobravam visivelmente para fora (`leftElbow.x: 138 → 132.3` sob `executionPose`), dando aspecto de barra fixa parcial.
- **Causa raiz técnica:** Sem `freeArms`, `solveHinge` calibra `upper + lower` pela pose mais estendida (`start`: alcance `54 px`, `shoulder.y = 82`, `hand.y = 28`). Baixar `shoulder.y` em apenas `2 px` (`82 → 80`) com `hand.y` fixo reduziu o alcance para `52 px` e forçou a interseção de esferas a empurrar o cotovelo lateralmente por `√(27² - 26²) ≈ 7.3 px`.
- **Solução exata aplicada:** Fixar `shoulder.y = 84`, `elbow.y = 56` e `hand.y = 28` nos keyframes `start` e `end` (alcance rígido constante de `56 px`, braços totalmente estendidos) e animar o encaixe escapular pela elevação sutil de `head.y` (`66 → 63`) e `neck.y` (`78 → 76`) entre ombros estáveis.
- **Regra preventiva:** Em isometrias ou encaixes escapulares de braços estendidos (`isometric: true`), nunca variar a distância 3D `shoulder↔hand` sob `solveHinge`, pois qualquer encurtamento `δ` próximo à extensão máxima gera deslocamento lateral amplificado `Δ = √(L² - (L - δ)²)`.

#### 1.3 `ex-curl-up-mcgill` — Violação da razão perna/tronco na heurística de `projection: 'top'`
- **Exercício / Componente afetado:** `ex-curl-up-mcgill` (`src/data/animations/shouldersCoreMobilityExtra.ts` + `tests/exerciseGuides.test.ts`).
- **Erro / Sintoma observado:** Pré-rodada 1 (`tests/exerciseGuides.test.ts` — *mantém proporções anatômicas realistas em exercícios em pé*): `ex-curl-up-mcgill.front.start razão perna/tronco=2.14 (perna=94.0, tronco=44.0): expected 2.1363636363636362 to be less than or equal to 2.05`.
- **Causa raiz técnica:** A validação de proporções em `tests/exerciseGuides.test.ts` é disparada sempre que `span = max(leftFoot.y, rightFoot.y) - head.y > 130` (e `> 135`). Poses deitadas com `front.projection: 'top'` alinhadas verticalmente no canvas (`head.y = 30`, `leftFoot.y = 192`) entram nessa regra, e a combinação tronco curto (`44 px`) + perna estendida (`94 px`) ultrapassou o teto `2.05` além de encostar o pé na borda inferior.
- **Solução exata aplicada:** Recalibrar `front` (`head.y = 28`, `shoulder.y = 50`, `hip.y = 98` → tronco `48 px`; `leftKnee.y = 144`, `leftFoot.y = 186` → perna `88 px`, razão `1.83`) e ajustar proporcionalmente a `side` (`shoulder.x = 104`, `hip.x = 152`, `farFoot.x = 240`).
- **Regra preventiva:** Em poses deitadas com `projection: 'top'` cuja amplitude vertical supere `135 px`, manter `legLen / torso ∈ [1.55, 1.90]`, `head.y >= 26` e `foot.y <= 188`.

#### 1.4 `ex-crucifixo-inverso-halter` — Ausência de *foreshortening* lateral na vista de perfil
- **Exercício / Componente afetado:** `ex-crucifixo-inverso-halter` (`src/data/animations/shouldersCoreMobilityExtra.ts`).
- **Erro / Sintoma observado:** Rodada 1 (Crítico B) — `vista lateral` (50%, 75%, 100%): enquanto a `vista frontal` mostrava abdução horizontal pura (braços abrindo a 90° em T), a `vista lateral` projetava os braços quase em comprimento total para trás da coluna (`nearHand.x = 138` atrás de `shoulder.x = 172`), simulando extensão de ombro/remada.
- **Causa raiz técnica:** Desconsideração do encurtamento ortogonal (*foreshortening*): um movimento no plano coronal/transverso ao longo do eixo X da câmera frontal projeta-se comprimido no eixo sagital da câmera lateral, próximo à vertical do ombro.
- **Solução exata aplicada:** Comprimir a projeção sagital em `side.mid` (`nearElbow = (170, 119)`, `nearHand = (166, 135)`) e `side.end` (`nearElbow = (164, 103)`, `nearHand = (157, 104)`), preservando o comprimento 3D real com `freeArms: true` e ajustando a seta para `M 160 154 Q 152 130 154 108`.
- **Regra preventiva:** Em movimentos de abdução lateral/horizontal (eixo X dominante em `front`), reduzir `Δx_side` e `Δy_side` proporcionalmente à abertura frontal para preservar a norma 3D `√(Δx_side² + Δy_side² + Δx_front²) = L`.

#### 1.5 `ex-elevacao-y-inclinado` — Eixo de `ProjectedDumbbell` travado em `'depth'`
- **Exercício / Componente afetado:** `ex-elevacao-y-inclinado` (`src/data/animations/chestBackExtra.ts` + `src/data/animations/executionGeometry.ts:dumbbellAxis`).
- **Erro / Sintoma observado:** Rodada 1 (Crítico A) — `vista lateral` (0% e 25% vs 50%, 75%, 100%): transição abrupta na leitura do halter entre os quadros iniciais (aparentando massa única encostada/sobreposta ao banco) e os quadros elevados (haste e duas anilhas).
- **Causa raiz técnica:** O spec definia `neutralDumbbellAxis: 'depth'`, travando a haste horizontal na `side` (`depth = 1, down = 0`) independentemente do ângulo do antebraço, em vez de acompanhar a rotação do braço/antebraço no plano sagital com pegada neutra (polegares para cima).
- **Solução exata aplicada:** Alterar `neutralDumbbellAxis` de `'depth'` para `'forearm'`, fazendo `dumbbellAxis` calcular o eixo ortogonal ao vetor `elbow→hand` em todo o arco (`0%–100%`).
- **Regra preventiva:** Usar `neutralDumbbellAxis: 'depth'` somente quando a haste do halter permanecer horizontal em perfil durante todo o movimento (elevação lateral, crucifixo, búlgaro, step-up, panturrilha, caminhada unilateral); usar `'forearm'` quando o antebraço girar no plano sagital em pegada neutra (martelo, desenvolvimento neutro, elevação em Y).

#### 1.6 Nota de engenharia — Articulação distal de punho (`wristAngleDeg`) sem quebrar o modelo 3D
- **Exercício / Componente afetado:** `ex-flexao-punho-halter`, `ex-extensao-punho-halter` (`ExerciseExecutionScene.tsx:drawHand`).
- **Risco identificado:** `SidePose` e `FrontPose` terminam no centro do punho (`hand`). Rotacionar apenas a pega/halter em `drawHand` mantendo `hand` fixo criaria um vão visual entre o antebraço e a mão deslocada (`handPos`).
- **Solução aplicada:** Calcular `handPos` a `7.5 px` de `hand` segundo `wristRad = (wristAngleDeg * Math.PI) / 180` e desenhar um segmento-ponte (`<line x1={hand.x} y1={hand.y} x2={handPos.x} y2={handPos.y} strokeWidth="4.2" strokeLinecap="round" />`) antes de `<HandGrip />` e `<ProjectedDumbbell />`, mantendo intactos os pontos 3D validados por `executionPose`.
- **Regra preventiva:** Articulações distais que não pertencem ao esqueleto 3D (`wristAngleDeg`) devem sempre renderizar ponte contínua a partir do nó anatômico pai (`hand`).

---

### Categoria 2 — Renderização SVG, profundidade e destaques musculares

#### 2.1 `ex-rosca-inversa-halter` — Destaque de antebraço ofuscado pelo bíceps na vista lateral
- **Exercício / Componente afetado:** `ex-rosca-inversa-halter` (`src/data/animations/forearmsArmsExtra.ts` + `ExerciseExecutionScene.tsx`).
- **Erro / Sintoma observado:** Rodada 1 (Crítico A) — `vista lateral` (0%–100%): destaque vermelho visível apenas no braço superior (bíceps), deixando o antebraço (braquiorradial/extensores, alvo principal) cinza e incoerente com a `vista frontal`.
- **Causa raiz técnica:** Na `side`, o braço superior possuía uma faixa dedicada espessa (`strokeWidth="6.2"`) sobre `upperArm`, enquanto o antebraço dependia apenas do *highlight* de borda/preenchimento sutil de `Limb`. Com `activeHighlights: ['forearms', 'biceps']`, o braço superior dominava visualmente a leitura lateral.
- **Solução exata aplicada:** Adicionar linha de destaque dedicada no ventre do antebraço em `ExerciseExecutionScene.tsx` (`forearmSeg = subSegment(elbow, hand, 0.12, 0.72)`, `strokeWidth="4.6"` na `side` e `"4.4"` na `front`) e restringir `ex-rosca-inversa-halter.activeHighlights` a `['forearms']`.
- **Regra preventiva:** Manter paridade visual de destaque muscular entre `side` e `front` para segmentos distais e evitar incluir sinergistas maiores em `activeHighlights` de exercícios isoladores quando isso competir com o músculo-alvo.

#### 2.2 Destaque bilateral em exercícios unilaterais na vista frontal
- **Exercício / Componente afetado:** `ex-rosca-concentrada`, `ex-step-up-halter`, `ex-rotacao-externa-polia`, `ex-caminhada-unilateral`, `ex-abducao-quadril-polia`, `ex-panturrilha-unilateral` (`src/data/animations/types.ts` + `ExerciseExecutionScene.tsx`).
- **Erro / Sintoma observado:** Rodada 1 (Críticos A e B) e Rodada 2 (Crítico B) — na `vista frontal` (0%–100%), ambos os lados apareciam em vermelho em movimentos estritamente unilaterais (ambos os bíceps na rosca concentrada, ambos os quadríceps no step-up, ambos os ombros na rotação externa, ambas as panturrilhas na panturrilha unilateral, e ombros/trapézio + core inconsistentes na caminhada unilateral).
- **Causa raiz técnica:** `ExerciseExecutionScene.tsx` não possuía controle de lateralidade para os destaques frontais, aplicando `activeSet` simetricamente aos dois lados (`left*` e `right*`).
- **Solução exata aplicada:** Introduzir `activeSide?: 'left' | 'right'` em `ExerciseAnimationSpec` (`types.ts`), derivar `leftActive = spec.activeSide !== 'right'` e `rightActive = spec.activeSide !== 'left'` em `ExerciseExecutionScene.tsx` para filtrar `calves`, `quads`, `glutes`, `biceps`/`triceps`, `shoulders` e `forearms`, e configurar `activeSide` em todos os unilaterais (`'right'` em concentrada, rotação externa, step-up, abdução e panturrilha unilateral; `'left'` em caminhada unilateral com `activeHighlights: ['obliques', 'forearms']`).
- **Regra preventiva:** Todo exercício unilateral deve declarar `activeSide` alinhado ao lado carregado/ativo na `vista frontal` (observação: os *paths* de `obliques` no `torsoTransform` frontal ainda são espelhados em `[-1, 1]` e merecem filtragem futura por `activeSide`).

#### 2.3 `ex-flexao-bracos` — Peitorais desenhados sobre as costas na vista superior prona
- **Exercício / Componente afetado:** `ex-flexao-bracos` (`src/data/animations/chestBackExtra.ts` + `ExerciseExecutionScene.tsx`).
- **Erro / Sintoma observado:** Rodada 1 (Crítico A) — `vista superior` (0%–100%): embora a cabeça mostrasse a nuca (posição prona, barriga para baixo), os dois blocos vermelhos do peitoral eram desenhados sobre as costas/escápulas.
- **Causa raiz técnica:** `ex-flexao-bracos.front` declarava `projection: 'top'` sem `endOn: 'prone'`, fazendo o renderer frontal aplicar o mapa anatômico anterior (`chest`/`abs`) sobre a silhueta dorsal.
- **Solução exata aplicada:** Definir `endOn: 'prone'` em `ex-flexao-bracos.front` e implementar `proneOverhead = overhead && viewSpec.endOn === 'prone'` em `ExerciseExecutionScene.tsx`, preservando a silhueta completa do tronco (em vez da elipse usada em `endOn` sem `overhead`) e desenhando linha dorsal da coluna/escápulas sem blocos anteriores de peitoral/abdômen, mantendo visíveis `shoulders` e `triceps`.
- **Regra preventiva:** Toda vista `projection: 'top'` em decúbito ventral deve declarar `endOn: 'prone'` para acionar o render dorsal.

#### 2.4 `ex-elevacao-y-inclinado` — Encosto traseiro falso atrás da cabeça em `chest-supported-row`
- **Exercício / Componente afetado:** `ex-elevacao-y-inclinado` (`ExerciseExecutionScene.tsx:renderFrontApparatus`).
- **Erro / Sintoma observado:** Rodada 2 (Crítico A) — `vista frontal` (0%–100%): um retângulo cinza aparecia atrás das costas/cabeça do boneco, dando impressão de estar sentado com as costas apoiadas no encosto (como supino inclinado), em contradição direta com o apoio ventral da `vista lateral`.
- **Causa raiz técnica:** `case 'chest-supported-row'` em `renderFrontApparatus()` desenhava `<rect x={sx - 16} y="66" width="32" height="60" .../>` na camada de fundo (atrás do tronco), duplicando o apoio de peito que já era renderizado na camada frontal diante do tórax (`x={shoulderMid.x - 12} y={shoulderMid.y + 6}`).
- **Solução exata aplicada:** Remover o `<rect>` traseiro de `case 'chest-supported-row'` em `renderFrontApparatus()`, mantendo atrás apenas o assento/pés do banco e na frente a almofada de apoio peitoral.
- **Regra preventiva:** Aparelhos de apoio frontal (`chest-supported-row`) nunca devem renderizar encosto atrás da cabeça/costas na camada de fundo da `vista frontal`.

#### 2.5 `ex-pull-through-polia` — Destaque anterior de quadríceps ativado por `hamstrings`
- **Exercício / Componente afetado:** `ex-pull-through-polia` (`ExerciseExecutionScene.tsx`).
- **Erro / Sintoma observado:** Rodada 1 (Crítico B) — `vista frontal` (0%–100%): as coxas exibiam destaque vermelho na face anterior (aspecto de quadríceps), divergindo da `vista lateral` (glúteos e posteriores).
- **Causa raiz técnica:** Na `vista frontal`, os `Limb` de `thighs` usavam `highlight={activeSet.has('quads') || activeSet.has('hamstrings')}`, iluminando a face anterior da coxa mesmo quando apenas `'hamstrings'` estava ativo.
- **Solução exata aplicada:** Alterar a condição de destaque anterior de `thighs` na `vista frontal` para `leftActive && activeSet.has('quads')` / `rightActive && activeSet.has('quads')`.
- **Regra preventiva:** Na câmera frontal, nunca mapear grupos estritamente posteriores (`hamstrings`) sobre superfícies anteriores das coxas.

#### 2.6 `ex-agach-sumo-halter` e `ex-pull-through-polia` — Ordem de profundidade para carga entre as pernas
- **Exercício / Componente afetado:** `ex-agach-sumo-halter`, `ex-pull-through-polia` (`src/data/animations/types.ts` + `ExerciseExecutionScene.tsx` + `src/data/animations/legsExtra.ts`).
- **Erro / Sintoma observado:** Rodada 1 (Crítico B) — `vista lateral`: no sumô (25%–100%), mão, antebraço e halter vertical passavam por cima (à frente) da coxa/joelho próximo; no pull-through (0%–100%, sobretudo 50%–100%), mãos, antebraço e corda branca passavam por cima da perna próxima, em vez de entre as pernas.
- **Causa raiz técnica:** Na vista lateral de `ExerciseExecutionScene.tsx`, `perna próxima` era sempre desenhada antes de `antebraço + carga/corda`, colocando qualquer carga no plano mediano à frente da coxa próxima.
- **Solução exata aplicada:** Adicionar `loadBetweenLegs?: boolean` em `ExerciseAnimationSpec`, extrair `sideForearm` e `sideNearArmLoad` em `ExerciseExecutionScene.tsx` e renderizá-los **antes** da `perna próxima` (depois dos membros distantes) quando `loadBetweenLegs` for `true`. Habilitar a flag nos dois exercícios e adicionar asserção de ordem DOM em `tests/executionScenes.test.ts`.
- **Regra preventiva:** Todo exercício em que halter, barra ou cabo passe entre as pernas na vista lateral deve habilitar `loadBetweenLegs: true` e ser coberto por teste de ordem DOM (`compareDocumentPosition`).

---

### Categoria 3 — Trajetória de cabos, sincronia entre câmeras e convenção lateral/frontal

#### 3.1 `ex-triceps-frances-polia` — Cabo cruzando cabeça/pescoço e pico invertido em 50% na frontal
- **Exercício / Componente afetado:** `ex-triceps-frances-polia` (`src/data/animations/forearmsArmsExtra.ts`).
- **Erro / Sintoma observado:** Rodada 1 (Crítico A) — (a) `vista lateral` (25%–100%): cabo saía da roldana traseira cortando ombro/costas (25%), pescoço/nuca (50%) e meio da cabeça/rosto (75%–100%); (b) `vista frontal` vs `vista lateral` (50%–100%): a lateral estendia até 100%, mas a frontal atingia o ponto mais alto já em 50% (`mid.y = 31`) e voltava a flexionar em 75% e 100% (`end.y = 54`, quase igual a `start.y = 57`).
- **Causa raiz técnica:** (a) Roldana posicionada baixa (`anchorY: 112`) em relação à cabeça (`y = 40`) e às mãos (`y = 30..57`), fazendo o segmento `anchor→ropeRing` atravessar o corpo/crânio; (b) `front.end.hand.y = 54` copiou a descida em arco para frente da vista lateral em vez de manter progressão monotônica até o pico visual frontal.
- **Solução exata aplicada:** Subir a roldana (`anchorX: 66, anchorY: 54` na `side`; `anchorY: 54` na `front`), inclinar o tronco levemente à frente (`head = (176, 47)`), elevar o arco das mãos na `side` (`y: 38 → 25 → 34`) para manter o cabo acima do crânio, e tornar a `front` estritamente monotônica até 100% (`y: 38 → 30 → 24`).
- **Regra preventiva:** (1) Em polias atrás do atleta, validar que o segmento `anchor→ring/hand` não intercepta cabeça ou tronco em `[0..1]`; (2) em exercícios dinâmicos, garantir que `0%` seja sempre o início e `100%` o pico de contração em **ambas** as câmeras, sem pico prematuro em 50%/75%.

#### 3.2 `ex-rotacao-externa-polia` — Cabo sobrepondo cabeça/nariz na vista superior e rotação invertida na frontal
- **Exercício / Componente afetado:** `ex-rotacao-externa-polia` (`src/data/animations/shouldersCoreMobilityExtra.ts`).
- **Erro / Sintoma observado:**
  - Rodada 1 (Crítico B): na `vista superior` (50%–100%), o cabo atravessava cabeça, pescoço e tronco (`anchorY: 112`); na `front`, havia conflito entre lado na tela e o texto *"Cotovelo direito"*.
  - Rodada 2 (Crítico B): após subir para `anchorY: 84`, o cabo ainda tangenciava o nariz em 100%, e a inversão dos keyframes na `front` (`start.rightHand.x = 182 → 242` vs inversão para dentro) acabou gerando **rotação interna** (mão indo do lado da polia para a barriga a favor do cabo), contradizendo a `vista superior`.
- **Causa raiz técnica:** (a) Na `vista superior` (`pallofPlan`), a cabeça projeta-se próximo de `y ≈ 98..117`, exigindo `anchorY <= 70` para manter o cabo livre à frente do rosto em 100%; (b) erro de sinal ao conciliar espelhamento anatômico vs tela entre `top` (olhando para cima: direita anatômica = direita da tela) e `front` (olhando para a câmera: direita da tela = esquerda anatômica) mantendo a polia em `anchorX = 56`.
- **Solução exata aplicada:** Ajustar `side.apparatusConfig.anchorY = 70` com `nearHand.x: 176 → 192 → 180` (cabo totalmente livre à frente da cabeça em `0%–100%`); na `front`, manter a polia à esquerda (`anchorX: 56`), `activeSide: 'right'`, mão partindo cruzada à frente do abdômen (`x = 176` em 0%) e girando para fora afastando-se da polia (`x = 212` em 50% → `x = 240` em 100%), usando linguagem neutra (*"Cotovelo ativo"*) no `gripNote`.
- **Regra preventiva:** Em polias unilaterais, verificar matematicamente que a distância `hand↔anchor` **aumenta** na fase concêntrica (0%→100%) e que o cabo mantém folga mínima da cabeça/nariz em todos os 5 quadros; preferir termos neutros (*"braço/lado ativo"*) no `gripNote` quando `top` e `front` tiverem espelhamentos visuais distintos.

#### 3.3 `ex-caminhada-unilateral` — Inversão esquerda/direita entre câmeras e seta vertical inadequada
- **Exercício / Componente afetado:** `ex-caminhada-unilateral` (`src/data/animations/shouldersCoreMobilityExtra.ts`).
- **Erro / Sintoma observado:** Rodada 1 (Crítico B) — (a) na `vista frontal`, o halter estava no lado direito da tela (= mão esquerda anatômica), enquanto na `vista lateral` (`faceDir: 1`) o halter era desenhado na mão próxima à câmera (= mão direita anatômica); (b) seta vertical para cima atrás das costas (`M 136 92 V 68`) na `vista lateral` não condizia com o deslocamento horizontal da caminhada.
- **Causa raiz técnica:** Esquecimento da regra de espelhamento em `ExerciseExecutionScene.tsx`: para `faceDir: 1`, `near` corresponde ao lado direito do boneco, que na `front` aparece à esquerda da tela (`left`). O spec deixava `front.apparatusConfig.cableHand` implícito como `'right'`. Além disso, a seta vertical na `side` tentava indicar postura estática em um exercício de marcha.
- **Solução exata aplicada:** Configurar `front.apparatusConfig: { cableHand: 'left' }`, `activeSide: 'left'` e `side.apparatusConfig: { cableHand: 'near' }` (ou coerência no lado distante/ativo conforme a carga visual), e substituir as setas da `side` por seta horizontal limpa no solo (`motionArrows: ['M 134 182 H 184']`).
- **Regra preventiva:** Seguir a tabela de convenção de lateralidade (`faceDir: 1` → `near` = lado direito anatômico = `left` na tela frontal) e manter as `motionArrows` coerentes com o vetor do deslocamento principal em cada câmera.

#### 3.4 `ex-abducao-quadril-polia` — Torre desalinhada, ausência de seta lateral e pouca separação da perna
- **Exercício / Componente afetado:** `ex-abducao-quadril-polia` (`src/data/animations/legsExtra.ts`).
- **Erro / Sintoma observado:**
  - Rodada 1 (Crítico B): `vista lateral` sem seta visível (`M 208 186 V 170` minúscula/ofuscada) e boneco voltado **de frente** para a torre (`anchorX: 242`) em contradição com a `front` (de lado para a torre).
  - Rodada 2 (Crítico B): após mover a torre para `anchorX: 112` atrás das costas (`head.x = 174`), o cabo puxava por trás (aspecto de extensão de quadril) e a perna ativa em 100% (`y = 175`) mal se separava da perna de apoio (`y = 188`).
- **Causa raiz técnica:** Em vista de perfil (`side`), quando a torre fica ao lado do atleta na `front`, sua posição real no eixo sagital X coincide com o plano do corpo (em profundidade), não à frente nem distante atrás das costas.
- **Solução exata aplicada:** Alinhar a torre ao plano do corpo na `side` (`anchorX: 164` com tronco em `x = 154` e `farHand = (166, 72)` apoiada lateralmente), ampliar a elevação/separação da perna ativa em direção à câmera (`nearKnee = (160, 138)`, `nearFoot = (166, 168)` vs apoio `(152, 188)`) e adicionar seta curva visível fora do tornozelo (`M 184 184 Q 192 170 186 156`).
- **Regra preventiva:** Quando torre ou apoio ficar lateral ao corpo na `front`, posicionar `anchorX` próximo ao X do tronco na `side` (em profundidade); garantir separação visual inequívoca entre perna ativa e de apoio e setas legíveis sem colisão com o cabo.

#### 3.5 `ex-panturrilha-unilateral` — Lado ativo, halter e degrau dessincronizados entre câmeras
- **Exercício / Componente afetado:** `ex-panturrilha-unilateral` (`src/data/animations/legsExtra.ts` + `ExerciseExecutionScene.tsx:single-calf-step`).
- **Erro / Sintoma observado:** Rodada 2 (Crítico B, após fim do truncamento) — na `side`, perna ativa e halter estavam do mesmo lado (`near`), mas na `front` o degrau cobria ambos os pés (`x = 128, width = 64`), o pé livre ficava baixo (`y = 178`) quase tocando o degrau (`benchY = 182`) e ambas as panturrilhas ficavam vermelhas, causando leitura invertida do lado ativo vs halter/corrimão.
- **Causa raiz técnica:** Ausência de `activeSide: 'right'`, largura excessiva do degrau em `case 'single-calf-step'` na `front`, e pouca folga vertical do pé não-ativo.
- **Solução exata aplicada:** Definir `activeSide: 'right'` (mesmo lado do halter `cableHand: 'right'`), estreitar o degrau em `single-calf-step` na `front` para `x="156" width="34"` (exclusivamente sob o pé ativo em `x = 173`), e elevar o pé livre (`leftFoot.y: 168 → 158`, `leftKnee.y: 144 → 134`).
- **Regra preventiva:** Em aparelhos unilaterais de degrau/caixa, o degrau deve estar apenas sob o pé ativo, a perna livre deve manter folga vertical clara (`>= 12 px` acima do degrau) e `activeSide` deve alinhar perna ativa, carga e apoio nas duas câmeras.

---

### Categoria 4 — Pipeline de renderização PNG e build

#### 4.1 Resolução de dependências e duplicidade de React por casing de drive (`D:` vs `d:`) no Windows + Vite SSR
- **Exercício / Componente afetado:** Script de geração de folhas de contato (`render-contact-sheets.mjs` + `ExerciseExecutionScene.tsx` via `useId()`).
- **Erro / Sintoma observado:**
  1. `ERR_MODULE_NOT_FOUND: Cannot find package 'vite'` ao executar o script fora de `app/`.
  2. `Invalid hook call` / `TypeError: Cannot read properties of null (reading 'useId')` dentro de `ExerciseExecutionScene`.
  3. `ReferenceError: module is not defined` ao tentar carregar `'react'` via `vite.ssrLoadModule('react')`.
- **Causa raiz técnica:** No Windows, `path.resolve(...)` preservou a letra da unidade em minúsculo (`d:`), enquanto o Vite e os módulos carregados internamente resolveram o caminho canônico do sistema de arquivos em maiúsculo (`D:`). No cache de módulos sensível a maiúsculas/minúsculas do Node, `react` foi carregado em `D:` e `react-dom` em `d:`, instanciando duas cópias de React e quebrando o dispatcher de hooks (`useId`).
- **Solução exata aplicada:** Normalizar o diretório raiz com `realpathSync.native(...)`, criar `require = createRequire(resolve(APP_DIR, 'package.json'))`, configurar `ssr: { external: ['react', 'react-dom'] }` no `createServer` do Vite e carregar `react` / `react-dom/server` via `require(...)`.
- **Regra preventiva:** Todo script Node + Vite SSR no Windows deve normalizar `APP_DIR` com `realpathSync.native`, ancorar `createRequire` em `app/package.json` e manter `ssr: { external: ['react', 'react-dom'] }`.

#### 4.2 Chrome Headless sem `--user-data-dir` e truncamento vertical com `--screenshot`
- **Exercício / Componente afetado:** Pipeline de captura PNG (`ex-mergulho-maquina`, `ex-elevacao-y-inclinado`, `ex-alongamento-flexor-quadril`, `ex-panturrilha-unilateral`).
- **Erro / Sintoma observado:**
  1. Chamada inicial do Chrome headless encerrou com código `0` sem gravar nenhum PNG.
  2. Na Rodada 1, ao renderizar 6–8 exercícios por página HTML com `--window-size=1380,4300` / `3300` / `3800` e fatiar depois em PIL, os 4 arquivos cortaram o rodapé, omitindo vistas inteiras dos últimos exercícios de cada grupo e gerando 4 reprovações na auditoria.
- **Causa raiz técnica:** (1) Sem `--user-data-dir` dedicado, o processo headless pode delegar a uma sessão Chrome já aberta e sair imediatamente; (2) `--screenshot` no Chrome headless captura estritamente os limites de `--window-size=W,H` (não a altura total do `document`), truncando silenciosamente o excedente inferior.
- **Solução exata aplicada:** (1) Usar `--headless=new --disable-gpu --user-data-dir=<dir_isolado> --hide-scrollbars` com espera pelo término do processo; (2) paginar já na geração HTML para **3–4 exercícios por folha** (6–8 faixas) com `--window-size=1380,2000` (3 exercícios) e `1380,2600` (4 exercícios), eliminando o corte e o fatiamento posterior.
- **Regra preventiva:** Limitar cada folha HTML a no máximo 3–4 exercícios, dimensionar a altura do viewport com folga explícita (`>= 120 + faixas * 300`) e checar a margem inferior do PNG antes de enviar à revisão visual.

#### 4.3 Divergência de vocabulário `ActiveBodyRegion` vs `MuscleId` no `tsc -b`
- **Exercício / Componente afetado:** `ex-step-up-halter` (`src/data/animations/legsExtra.ts`) durante `npm run build` (`tsc -b && vite build`).
- **Erro / Sintoma observado:** Após os 37 testes do Vitest passarem, o build falhou com `src/data/animations/legsExtra.ts(175,43): error TS2322: Type '"glute-med"' is not assignable to type 'ActiveBodyRegion'`.
- **Causa raiz técnica:** O projeto usa dois tipos distintos: `MuscleId` (22 músculos granulares em `src/data/muscleAnatomy.ts`, usados por `exerciseGuides.ts`, incluindo `'glute-med'`, `'chest-upper'`, `'deltoid-rear'`, etc.) e `ActiveBodyRegion` (16 regiões simplificadas em `src/data/animations/types.ts`, usadas por `activeHighlights`). Como o Vitest transpila TypeScript via esbuild sem checagem estrita de tipos, o erro só surgiu no `tsc -b`.
- **Solução exata aplicada:** Remover `'glute-med'` de `ex-step-up-halter.activeHighlights`, mantendo `['quads', 'glutes']`.
- **Regra preventiva:** Rodar `npx tsc -b --noEmit` (ou `npm run build`) junto aos testes ao adicionar novas animações e consultar o mapeamento `MuscleId → ActiveBodyRegion` da Seção 3.

---

## 3. Tabela de Referência Rápida

### 3.1 Flags e campos de `ExerciseAnimationSpec`

| Campo / Flag | Tipo / Valores | Quando usar | Armadilhas comuns |
| :--- | :--- | :--- | :--- |
| `freeArms` | `boolean` | Movimentos em arco aberto (roscas, elevações, crucifixos, tríceps, pulldown estendido, rotação externa) | Esquecer de definir força `solveHinge` e distorce/dobra o cotovelo perto da extensão |
| `freeLegs` | `boolean` | Membro inferior livre no espaço (extensora, flexora, adutora/abdutora, abdução na polia) | Sem a flag, `solveHinge` tenta prender o pé como cadeia fechada |
| `topReplacesSide` | `boolean` | Quando a vista superior substitui a lateral (ex.: `ex-pallof-press`, `ex-rotacao-externa-polia`) | A vista `side` ainda fornece a profundidade via `pallofPlan`; manter `anchorY` livre do rosto |
| `overheadSymmetric` | `boolean` (padrão `true`) | `false` para movimentos assimétricos/unilaterais na vista superior substituída (`ex-rotacao-externa-polia`) | Com `true`, `pallofPlan` calcula a média entre `near` e `far` e apaga o movimento unilateral |
| `neutralDumbbellAxis` | `'depth' \| 'forearm'` | `'depth'` = haste horizontal em perfil; `'forearm'` = haste acompanha rotação do antebraço | Usar `'depth'` quando o antebraço gira no plano sagital gera salto visual na projeção |
| `activeSide` | `'left' \| 'right'` | Todo exercício unilateral com vista frontal (`rosca-concentrada`, `step-up`, `abducao-quadril`, `panturrilha-unilateral`, `rotacao-externa`, `caminhada-unilateral`) | Sem `activeSide`, os dois lados acendem em vermelho na `front` |
| `loadBetweenLegs` | `boolean` | Carga ou cabo passa entre as pernas na vista lateral (`sumô`, `pull-through`) | Sem a flag, halter/corda é desenhado sobre a coxa próxima à câmera |
| `isometric` | `boolean` | Pranchas, *dead hang*, isometrias | Em `isometric` com `solveHinge`, não variar distância `root↔tip` |
| `front.endOn` | `'prone' \| 'supine'` | `'prone'` obrigatório em `projection: 'top'` de bruços (`flexão`, `prancha`, `bird-dog`) | Sem `'prone'` em `projection: 'top'`, os peitorais aparecem sobre as costas |
| `side.wristAngleDeg` | `ScalarKeyframe` | Flexão/extensão isolada de punho com antebraço fixo | Sem ponte de punho causaria vão; já tratada em `drawHand` |
| `side.spineArch` | `ScalarKeyframe` | Arredondamento/extensão da coluna em quatro apoios (`ex-gato-camelo`) | Não alterar `shoulder.y`/`hip.y` contra apoios fixos ao mesmo tempo |

### 3.2 Mapeamento `MuscleId` (`exerciseGuides.ts`) → `ActiveBodyRegion` (`types.ts`)

| `MuscleId` | `ActiveBodyRegion` equivalente |
| :--- | :--- |
| `chest-upper`, `chest-mid` | `chest` |
| `deltoid-front`, `deltoid-side`, `deltoid-rear`, `rotator-cuff` | `shoulders` (e `upper-back` para manguito/escapulares quando aplicável) |
| `traps-upper` | `traps` |
| `traps-mid` | `upper-back` |
| `lats` | `lats` |
| `lower-back` | `lower-back` |
| `biceps`, `triceps`, `forearms`, `abs`, `obliques` | idênticos (`biceps`, `triceps`, `forearms`, `abs`, `obliques`) |
| `glutes`, `glute-med` | `glutes` |
| `quads`, `adductors`, `hamstrings` | idênticos (`quads`, `adductors`, `hamstrings` — `hamstrings` só destaca na lateral) |
| `calves-gastroc`, `calves-soleus` | `calves` |

### 3.3 Convenção de coordenadas e lateralidade

- **Canvas:** `viewBox 0 0 320 220`, chão em `y = 190`, pés apoiados em `y = 188`, `head.y >= 26` em pé (`>= 16` em qualquer pose), todos os pontos em `x ∈ [16, 304]`, `y ∈ [22, 192]`.
- **Proporções em pé (`span > 135`):** `legLen / torso ∈ [1.55, 1.90]`, `shoulderWidth ∈ [32, 40]`.
- **Espelhamento de lados:** na vista `side` com `faceDir: 1` (atleta olhando para a direita), `near` é o lado **direito anatômico** e `far` é o **esquerdo anatômico**. Na vista `front` (atleta olhando para a câmera), `left` (`x < 160`, esquerda da tela) corresponde visualmente ao lado direito do atleta e `right` (`x > 160`, direita da tela) ao esquerdo — atenção: `executionGeometry.ts` acopla numericamente `near↔right` e `far↔left` para cálculo 3D de profundidade, portanto movimentos assimétricos devem ser conferidos visualmente nas duas câmeras junto com `activeSide` e `cableHand`.

---

## 4. Checklist Obrigatório de Autoria e Auditoria Visual (Pré-Commit)

1. **Etapa Matemática e TypeScript**
   - [ ] `npx tsc -b --noEmit` passa sem erros (`ActiveBodyRegion` válido, sem `MuscleId` indevido).
   - [ ] `npm test -- --run` passa em 100% das 101 amostras 3D (`maxError < 0.01`, `inBounds`, razão perna/tronco, variação projetada `<= 40%`).
   - [ ] Zero URLs externas e zero dados pessoais nos arquivos de `src/`.
2. **Etapa de Renderização PNG**
   - [ ] Folhas HTML paginadas com no máximo **3–4 exercícios por página** (`0%, 25%, 50%, 75%, 100%` em ambas as câmeras).
   - [ ] Script SSR com `realpathSync.native` e `ssr: { external: ['react', 'react-dom'] }`.
   - [ ] Chrome invocado com `--headless=new --user-data-dir=<dir_isolado>` e `--window-size` folgado (`2000 px` para 3 exercícios, `2600 px` para 4), verificando margem inferior íntegra antes da leitura.
3. **Etapa de Auditoria Visual (12 Pontos)**
   - [ ] Apoios fixos sem flutuação nem penetração no solo/banco.
   - [ ] Cabos/cordas/alavancas conectados continuamente às mãos/tornozelos/roldanas sem atravessar cabeça, nariz, pescoço ou tronco.
   - [ ] Projeção 3D coerente de halteres e anilhas em toda a amplitude.
   - [ ] Ordem de profundidade correta (`loadBetweenLegs` no sumô/pull-through; sem encosto traseiro em `chest-supported-row`).
   - [ ] Destaques musculares fiéis à vista (dorsal em `prone`, sem `quads` quando só `hamstrings` está ativo, `activeSide` restrito ao lado ativo em unilaterais).
   - [ ] Sincronia monotônica `0% → 100%` entre as duas câmeras, transição suave em `25%/50%/75%` e setas limpas longe do rosto.
4. **Etapa Final**
   - [ ] Atualizar [`criterios-animacoes.md`](./criterios-animacoes.md), rodar `npm test -- --run && npm run build` e conferir `git status`.

---

## 5. Propostas de Testes Preventivos e Melhorias na Engine

Os itens abaixo compõem o backlog recomendado para blindar futuras expansões contra regressões:

1. **Invariante de `activeSide` em unilaterais (`tests/executionScenes.test.ts`):** identificar exercícios com carga unilateral (`dumbbell-near`, `cableFoot` ou `cableHand: 'left' | 'right'`) e exigir `activeSide` definido, verificando no DOM da `vista frontal` que apenas os membros do lado ativo recebem preenchimento `#EF4444`/`#F97316`.
2. **Guarda de vista superior prona (`tests/executionScenes.test.ts`):** para qualquer spec com `front.projection === 'top' && front.endOn === 'prone'`, verificar no SVG renderizado que não existem blocos de peitoral nem abdômen destacados sobre o dorso.
3. **Detecção de colisão cabo–cabeça/tronco (`tests/executionScenes.test.ts`):** em cenas com `apparatus === 'cable-single'` ou `load === 'rope'`, calcular a distância mínima entre o segmento `anchor→target` e os centros de `head` (e `neck` em `side`/`top`) ao longo de `[0..1]`, falhando se cruzar o raio da cabeça sem intenção frontal de polia alta à frente do rosto.
4. **Sincronia de pico / monotonicidade entre câmeras (`tests/exerciseGuides.test.ts`):** para exercícios dinâmicos não-cíclicos (exceto mobilidades alternadas como `ex-gato-camelo`), validar que a pose de `100%` não retorna próxima à de `0%` quando `50%` está mais distante (evitando o erro de pico em `50%`/`75%`).
5. **Alerta de colinearidade sob `solveHinge` (`tests/executionScenes.test.ts`):** quando `freeArms`/`freeLegs` for `false` e a distância `root→tip` variar entre `start` e `end`, verificar que `normalLength` do hint em `solveHinge` não colapsa perto de `0` nem induz flexão espúria em specs `isometric: true`.
6. **Coerência semântica guia ↔ animação e legibilidade de `motionArrows` (`tests/exerciseGuides.test.ts`):** validar que todo `primaryMuscles` do guia possui região correspondente em `activeHighlights` (via mapa da Seção 3.2) e que cada `motionArrows` tem comprimento mínimo legível (`>= 10 px`) e não cruza o círculo da cabeça.
7. **Proteção de renderização frontal (`tests/executionScenes.test.ts`):** garantir via DOM que `chest-supported-row` não contém `<rect>` traseiro sobreposto à região da cabeça/pescoço (`y < 120`) e que um exercício exclusivo de `['hamstrings', 'glutes']` não destaca `quads` na vista frontal.
8. **Melhoria na engine — `obliques` unilaterais no `torsoTransform`:** aplicar `leftActive` / `rightActive` aos dois lados espelhados de `obliques` em `ExerciseExecutionScene.tsx` (atualmente ambos os flancos são destacados quando `'obliques'` está ativo em `activeHighlights`).
9. **Melhoria no pipeline — Gerador reutilizável em `app/scripts/`:** incorporar um script parametrizado de folhas de contato em `app/scripts/` usando `realpathSync.native` e cálculo automático de altura por grupo, removendo a dependência de scripts avulsos fora do repositório.
