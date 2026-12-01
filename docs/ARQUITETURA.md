# Arquitetura e Manutenção — GymLog PWA

Este documento orienta desenvolvedores e agentes de IA que precisarem manter, corrigir ou adicionar funcionalidades ao aplicativo no futuro.

- **URL de produção (GitHub Pages):** https://lucasgmsilveira.github.io/fitness-app/
- **Repositório:** https://github.com/lucasgmsilveira/fitness-app

## 1. Estrutura de Pastas (`app/`)

```text
app/
├── .github/workflows/deploy-pages.yml  # Pipeline automático para GitHub Pages
├── docs/
│   ├── ARQUITETURA.md                              # Este documento
│   ├── DEPLOY-GITHUB-PAGES.md                      # Guia de publicação e instalação no Android
│   ├── criterios-animacoes.md                      # Critérios visuais das câmeras por exercício
│   └── guia-erros-e-boas-praticas-animacoes.md     # Catálogo de erros, causas e prevenção em animações SVG
├── public/                             # Ícones PNG/SVG estáticos da PWA
├── scripts/
│   └── generate-icons.mjs              # Gerador Node puro dos ícones PNG (sem deps externas)
├── src/
│   ├── components/
│   │   ├── charts/                     # CalorieRing, TrendLineChart, MiniBarChart (SVG puro)
│   │   ├── exercises/                  # MuscleAnatomyDiagram, ExerciseExecutionScene, ExerciseVisualGuideModal, ProjectedDumbbell
│   │   ├── layout/                     # AppShell, BottomNav, QuickActionSheet
│   │   └── ui/                         # Card, Modal, ConfirmDialog, Badge, EmptyState
│   ├── data/
│   │   ├── animations/                 # Rigs, geometria e keyframes SVG modulares por grupo muscular (inclui `tendons.ts`)
│   │   ├── exerciseAnimations.ts       # Registro central das animações SVG (100% offline) dos exercícios
│   │   ├── exerciseGuides.ts           # Passo a passo, respiração, postura e músculos por exercício
│   │   ├── foodCatalog.ts              # Catálogo nutricional BR/RS (TACO, TBCA, IBGE POF)
│   │   └── muscleAnatomy.ts            # Diagrama anatômico SVG (frente/costas, incluindo `tibialis-anterior`) e regiões musculares
│   ├── db/
│   │   ├── types.ts                    # Interfaces TypeScript e constantes de domínio (programas, seções, modos de série, protocolos de tendão)
│   │   ├── database.ts                 # Instância Dexie (GymLogDB v3), índices e migrations v1 -> v2 -> v3
│   │   ├── programs.ts                 # Operações atômicas de programas (criar, duplicar em cópia profunda, ativar, arquivar, reordenar rotinas)
│   │   ├── seed.ts                     # Seed inicial (CURRENT_SEED_VERSION='10'), Programa ABCD, templates warmup/cooldown, bloco Tendões e upgrade
│   │   └── backup.ts                   # Exportação (schemaVersion 3), validação, normalização v1/v2->v3 e restauração JSON
│   ├── features/
│   │   ├── dashboard/DashboardPage.tsx # Painel inicial (calorias, macros, PRs, gráficos de carga/isometria/peso/freq/lombar)
│   │   ├── nutrition/                  # Diário alimentar, metas, catálogo, receitas e Open Food Facts
│   │   ├── settings/                   # Aparência, backup JSON, medidas corporais, check-in
│   │   └── workouts/                   # Programas de treino (seletor, ProgramFormModal, ProgramManagerModal), Rotinas A/B/C/D, TendonSuggestionModal, StartWorkoutModal, treino ativo (com cadência), RestTimerBar, SetCountdownBar, histórico
│   ├── utils/
│   │   ├── appearance.ts               # Preferências visuais (fonte, destaque, contraste, densidade)
│   │   ├── date.ts                     # Datas sempre no fuso local (YYYY-MM-DD)
│   │   ├── foodSearch.ts               # Busca sem acentos, sinônimos regionais e filtros
│   │   ├── nutritionMath.ts            # Escala de macros/fibras, base 100g e receitas próprias
│   │   ├── openFoodFacts.ts            # Consulta opcional por código de barras EAN (Open Food Facts)
│   │   ├── warmupCooldown.ts           # Helpers e aplicação de templates de aquecimento/volta à calma
│   │   └── workoutStats.ts             # Volume, PRs, frequência semanal, próximo treino sugerido e resumo por seção/modo
│   ├── App.tsx                         # Orquestração de abas, useLiveQuery e modais rápidos
│   ├── main.tsx                        # Ponto de entrada + registerSW({ immediate: true })
│   └── index.css                       # Tailwind CSS v4 + tokens de tema escuro
├── tests/
│   ├── appearance.test.ts              # Testes de preferências visuais
│   ├── calculations.test.ts            # Testes unitários de datas, treinos (seções/modos) e nutrição
│   ├── executionScenes.test.ts         # Testes de cobertura de cenas e animações de execução
│   ├── exerciseGuides.test.ts          # Testes de cobertura anatômica, animações e ausência de links externos
│   ├── foodCatalog.test.ts             # Testes do catálogo BR/RS, busca, receitas e Open Food Facts
│   ├── programs.test.ts                # Testes de programas, cópia profunda, migration v2->v3, seed v8->v9 e backup v2->v3
│   ├── workoutFlows.test.ts            # Testes de fluxo UI (seções, tendões, programas e backup)
│   └── backup.test.ts                  # Testes de seed (v1..v8), migration Dexie v1->v3 e backup v1/v2/v3
└── vite.config.ts                      # Configuração de base path + VitePWA/Workbox
```

## 2. Banco de Dados Local (IndexedDB + Dexie.js)

Definido em [`src/db/database.ts`](../src/db/database.ts) (`GymLogDB`, versão `3`):

| Tabela | Chave / Índices | Conteúdo |
| :--- | :--- | :--- |
| `programs` | `id, name, updatedAt` | Programas de treino (`WorkoutProgram`), com `isActive`, `isArchived`, `createdAt` e `updatedAt` (booleanos não indexados no IndexedDB) |
| `exercises` | `id, name, muscleGroup` | Catálogo de exercícios (padrão + personalizados), com `trackingMode` (`'reps' \| 'time' \| 'cardio'`), `tendonProtocol` opcional (`'isometric' \| 'eccentric' \| 'hsr'`), `defaultTempo` e `defaultDurationSec` |
| `routines` | `id, programId, order, name` | Fichas de treino pertencentes a um programa (`programId`, relação 1:N com cópia profunda ao duplicar), com itens separados por `section` (`warmup`, `main`, `cooldown`), `trackingMode` e `tempo` |
| `workoutSessions` | `id, status, date, startedAt, routineId, programId` | Sessões ativas (`status: 'active'`) e concluídas (`completed`), com `programId`/`programName` opcionais e séries suportando carga/reps, `durationSec`, `speedKmh`, `inclinePct`, `tempo` e `tendonProtocol` |
| `foods` | `id, name` | Catálogo de alimentos e receitas próprias (com metadados opcionais: `category`, `preparation`, `source`, `fiber`, `isRegionalRS`, `aliases`, `recipeIngredients`) |
| `mealEntries` | `id, date, mealType, [date+mealType]` | Itens consumidos no diário alimentar por data (inclui `fiber` opcional) |
| `nutritionGoals` | `id` (`'default'`) | Metas diárias de kcal, macros e água |
| `dailyCheckins` | `date` (`YYYY-MM-DD`) | Peso, medidas corporais, água e nota lombar (0–10) |
| `appMeta` | `key` | Metadados internos (`seeded`, `seedVersion`, `lastBackupAt`, `lastRestoreAt`, `tendonSuggestionDismissed`) |

- **Migration `v1 → v2` (`GymLogDB`)**: preserva todos os índices da v1 e normaliza registros existentes sem `trackingMode`, `section` ou campos de tempo/cardio, preenchendo `trackingMode: 'reps'` nos exercícios/rotinas/logs, `section: 'main'` nas rotinas e sessões, e `durationSec: null`, `speedKmh: null`, `inclinePct: null` nas séries legadas.
- **Migration `v2 → v3` (`GymLogDB`)**: cria a tabela `programs`, adiciona os índices `programId` em `routines` e `workoutSessions`, cria o programa padrão `prog-abcd` (`"Programa ABCD"`, ativo) quando há rotinas existentes sem programa e vincula todas as rotinas legadas a ele sem alterar exercícios nem sessões históricas.
- **Modelo de Programas (1:N com cópia profunda)**: implementado em [`src/db/programs.ts`](../src/db/programs.ts), cada `Routine` pertence a um único programa (`programId`). Duplicar um programa gera novas rotinas e clona profundamente o array `exercises` (`deepCloneRoutineExercises`), garantindo que edições no novo programa nunca afetem o programa original. Os helpers mantêm os invariantes: no máximo um programa ativo, programa arquivado nunca permanece ativo e o arquivamento/exclusão do programa ativo promove automaticamente o próximo programa não arquivado.
- **Seed (`CURRENT_SEED_VERSION = '10'`)**: definido em [`src/db/seed.ts`](../src/db/seed.ts), cria `INITIAL_PROGRAM` (`prog-abcd`) vinculado às 4 rotinas padrão `INITIAL_ROUTINES`, inclui os templates `WARMUP_TEMPLATES` e `COOLDOWN_TEMPLATES` (`upper` e `lower`), 12 exercícios de adaptação tendínea (`SEED_TIMESTAMP_V8`), sugestões não destrutivas `TENDON_BLOCK_SUGGESTIONS` e upgrades incrementais (`v1..v9 → v10`) que vinculam rotinas órfãs sem sobrescrever edições nem apagar múltiplos programas. A meta nutricional padrão `INITIAL_GOAL` (`SEED_TIMESTAMP_V10`) é **2900 kcal · 115 g proteína · 430 g carboidrato · 80 g gordura · 2500 ml de água**; no upgrade para v10, a meta antiga (2200 kcal · 150 P · 240 C · 70 G) só é substituída se estiver intocada (`updatedAt = SEED_TIMESTAMP_V1` e valores iguais), preservando a água configurada. `applyStarterRoutinesABCD` recarrega apenas o `Programa ABCD`, preservando outros programas e todo o histórico.

### Seções de Treino, Modos de Série e Protocolos de Tendão

- **Seções (`WorkoutSection`)**: cada exercício em `RoutineExercise` e `WorkoutExerciseLog` pertence a `'warmup'` (Aquecimento), `'main'` (Treino Principal) ou `'cooldown'` (Volta à Calma).
- **Modos de acompanhamento (`TrackingMode`)**:
  - `'reps'`: carga (`weightKg`), repetições (`reps`) e cadência opcional (`tempo`, ex.: `'3-0-3'` ou `'1-0-4'`, detalhada por `formatTempoBreakdown`).
  - `'time'`: duração em segundos (`durationSec`), com carga opcional (`weightKg`) para isometrias com peso.
  - `'cardio'`: duração em segundos (`durationSec`), velocidade opcional (`speedKmh`) e inclinação opcional (`inclinePct`).
- **Protocolos de tendão (`TendonProtocol`)**: `'isometric'` (sustentação em `'time'`), `'eccentric'` (fase negativa lenta em `'reps'`) e `'hsr'` (*Heavy Slow Resistance* em `'reps'`), exibidos por badges no catálogo, editor, treino ativo, histórico e guia visual, além de sugestão opcional (`TendonSuggestionModal`) que anexa itens às rotinas sem sobrescrever edições existentes.
- **Isolamento das estatísticas principais e métricas de tempo sob tensão**: em [`src/utils/workoutStats.ts`](../src/utils/workoutStats.ts), `computeSessionTotals`, `computeRecentPRs` e `getExerciseProgressSeries` consideram **apenas** exercícios da seção `'main'` no modo `'reps'` para volume (kg), repetições, PRs de força dinâmica e gráfico de `Carga`, impedindo que séries isométricas (`'time'`) ou `'cardio'` distorçam volume ou recordes. A progressão de séries `'time'` na seção `'main'` é medida separadamente por `computeMainTimeSummary` e `getTimeExerciseProgressSeries` (tempo sob tensão total `TUT`, maior sustentação e carga máxima na sustentação, exibidos no histórico/resumo e na aba `Isometria` do Painel). Séries concluídas de aquecimento/volta à calma continuam resumidas separadamente por `computeSectionSummary`.

### Como evoluir o schema do banco no futuro (Migrations)

**Nunca altere `this.version(1)` ou `this.version(2)` diretamente se o app já estiver em uso.** Sempre adicione uma nova versão em `GymLogDB`:

```ts
this.version(1).stores({ ... });
this.version(2).stores({}).upgrade(async (tx) => { ... });
this.version(3).stores({
  // Apenas as tabelas que mudaram de índice ou novas tabelas
  dailyCheckins: 'date, updatedAt',
}).upgrade((tx) => {
  // Migração de dados existentes, se necessário
});
```

## 3. Formato do Backup JSON (`schemaVersion: 3`)

Implementado em [`src/db/backup.ts`](../src/db/backup.ts):

```json
{
  "app": "gymlog-pwa",
  "schemaVersion": 3,
  "exportedAt": "2026-11-30T09:00:00.000Z",
  "data": {
    "programs": [],
    "exercises": [],
    "routines": [],
    "workoutSessions": [],
    "foods": [],
    "mealEntries": [],
    "nutritionGoals": [],
    "dailyCheckins": []
  }
}
```

Regras importantes ao evoluir o backup:
- `exportBackup` emite sempre `schemaVersion: 3` (`CURRENT_BACKUP_SCHEMA_VERSION = 3`), incluindo `programs` e preservando `programId`/`programName`, `section`, `trackingMode`, `durationSec`, `speedKmh`, `inclinePct`, `tendonProtocol`, `defaultTempo`, `defaultDurationSec` e `tempo`.
- `parseAndValidateBackup` aceita `schemaVersion: 3`, `schemaVersion: 2` e backups legados `schemaVersion: 1`, validando `app === 'gymlog-pwa'` e todas as coleções obrigatórias (`programs` é obrigatória na v3 e opcional na v1/v2).
- `normalizeBackupPayload` (aplicado em `parseAndValidateBackup` e `restoreBackup`) preenche os defaults da v2 em backups `schemaVersion: 1`, cria automaticamente o programa padrão `"Programa ABCD"` (`prog-abcd`, ativo) quando um backup legado v1/v2 sem `programs` contém rotinas, e vincula rotinas sem `programId` válido ao programa ativo/padrão.
- A restauração usa transação `db.transaction('rw', ...)` para limpar e reescrever todas as tabelas atomicamente.

## 4. Regras e Convenções Críticas

1. **Privacidade estrita (`../AGENTS.md`)**: nunca coloque dados pessoais reais (idade, altura, peso, histórico clínico ou detalhes de lesões) no código-fonte de `app/`, pois este diretório pode ser publicado no GitHub Pages.
2. **Datas sempre no fuso local**: use `getLocalDateString()` de `src/utils/date.ts`. **Nunca** use `new Date().toISOString().slice(0, 10)` para agrupar refeições ou treinos do dia, pois em fusos negativos (ex.: UTC-3) o dia vira às 21h.
3. **Subcaminho no GitHub Pages (`VITE_BASE_PATH`)**:
   - Referências estáticas em `index.html` devem usar `%BASE_URL%`.
   - `vite.config.ts` lê `process.env.VITE_BASE_PATH || '/'` e aplica o mesmo `base` em `manifest.start_url`, `manifest.scope` e no asset prefix do Vite.
   - `workbox.navigateFallback` usa `'index.html'` (relativo ao `base`).
4. **Regenerar ícones PWA**: caso altere o visual dos ícones, edite `scripts/generate-icons.mjs` e execute `npm run generate-icons`.
5. **Validação após mudanças**: sempre rode `npm test` e `npm run build` antes de fazer push.
6. **Coerência entre parâmetros de exercício, guias e animações**: alterações em `defaultTempo`, `defaultDurationSec`, `tendonProtocol` ou `notes` em `src/db/seed.ts` devem ser verificadas em conjunto com `src/data/exerciseGuides.ts` (`executionSteps`, `breathing`, `postureCues`) e `src/data/animations/*.ts` (`gripNote`). Respeite a notação `C-P-E` (subida–pausa–descida), onde `P = 0` proíbe instruções de pausa isométrica (como *"segure 1 segundo"*), e valide com `tests/exerciseGuides.test.ts`.
