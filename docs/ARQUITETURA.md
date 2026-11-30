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
│   │   ├── animations/                 # Rigs, geometria e keyframes SVG modulares por grupo muscular
│   │   ├── exerciseAnimations.ts       # Registro central das animações SVG (100% offline) dos exercícios
│   │   ├── exerciseGuides.ts           # Passo a passo, respiração, postura e músculos por exercício
│   │   ├── foodCatalog.ts              # Catálogo nutricional BR/RS (TACO, TBCA, IBGE POF)
│   │   └── muscleAnatomy.ts            # Diagrama anatômico SVG (frente/costas) e regiões musculares
│   ├── db/
│   │   ├── types.ts                    # Interfaces TypeScript e constantes de domínio (seções, modos de série)
│   │   ├── database.ts                 # Instância Dexie (GymLogDB v2), índices e migration v1 -> v2
│   │   ├── seed.ts                     # Seed inicial (CURRENT_SEED_VERSION='7'), templates warmup/cooldown e upgrade
│   │   └── backup.ts                   # Exportação (schemaVersion 2), validação, normalização v1->v2 e restauração JSON
│   ├── features/
│   │   ├── dashboard/DashboardPage.tsx # Painel inicial (calorias, macros, PRs, gráficos)
│   │   ├── nutrition/                  # Diário alimentar, metas, catálogo, receitas e Open Food Facts
│   │   ├── settings/                   # Aparência, backup JSON, medidas corporais, check-in
│   │   └── workouts/                   # Rotinas A/B/C/D, StartWorkoutModal, treino ativo, RestTimerBar, SetCountdownBar, histórico
│   ├── utils/
│   │   ├── appearance.ts               # Preferências visuais (fonte, destaque, contraste, densidade)
│   │   ├── date.ts                     # Datas sempre no fuso local (YYYY-MM-DD)
│   │   ├── foodSearch.ts               # Busca sem acentos, sinônimos regionais e filtros
│   │   ├── nutritionMath.ts            # Escala de macros/fibras, base 100g e receitas próprias
│   │   ├── openFoodFacts.ts            # Consulta opcional por código de barras EAN (Open Food Facts)
│   │   ├── warmupCooldown.ts           # Helpers e aplicação de templates de aquecimento/volta à calma
│   │   └── workoutStats.ts             # Volume, PRs, frequência semanal, progressão e resumo por seção/modo
│   ├── App.tsx                         # Orquestração de abas, useLiveQuery e modais rápidos
│   ├── main.tsx                        # Ponto de entrada + registerSW({ immediate: true })
│   └── index.css                       # Tailwind CSS v4 + tokens de tema escuro
├── tests/
│   ├── appearance.test.ts              # Testes de preferências visuais
│   ├── calculations.test.ts            # Testes unitários de datas, treinos (seções/modos) e nutrição
│   ├── executionScenes.test.ts         # Testes de cobertura de cenas e animações de execução
│   ├── exerciseGuides.test.ts          # Testes de cobertura anatômica, animações e ausência de links externos
│   ├── foodCatalog.test.ts             # Testes do catálogo BR/RS, busca, receitas e Open Food Facts
│   └── backup.test.ts                  # Testes de seed (v1..v7), migration Dexie v1->v2 e backup v1/v2
└── vite.config.ts                      # Configuração de base path + VitePWA/Workbox
```

## 2. Banco de Dados Local (IndexedDB + Dexie.js)

Definido em [`src/db/database.ts`](../src/db/database.ts) (`GymLogDB`, versão `2`):

| Tabela | Chave / Índices | Conteúdo |
| :--- | :--- | :--- |
| `exercises` | `id, name, muscleGroup` | Catálogo de exercícios (padrão + personalizados), com `trackingMode` opcional (`'reps' \| 'time' \| 'cardio'`) |
| `routines` | `id, order, name` | Fichas de treino A/B/C/D editáveis, com itens separados por `section` (`warmup`, `main`, `cooldown`) e `trackingMode` |
| `workoutSessions` | `id, status, date, startedAt, routineId` | Sessões ativas (`status: 'active'`) e concluídas (`completed`), com séries suportando carga/reps, `durationSec`, `speedKmh` e `inclinePct` |
| `foods` | `id, name` | Catálogo de alimentos e receitas próprias (com metadados opcionais: `category`, `preparation`, `source`, `fiber`, `isRegionalRS`, `aliases`, `recipeIngredients`) |
| `mealEntries` | `id, date, mealType, [date+mealType]` | Itens consumidos no diário alimentar por data (inclui `fiber` opcional) |
| `nutritionGoals` | `id` (`'default'`) | Metas diárias de kcal, macros e água |
| `dailyCheckins` | `date` (`YYYY-MM-DD`) | Peso, medidas corporais, água e nota lombar (0–10) |
| `appMeta` | `key` | Metadados internos (`seeded`, `seedVersion`, `lastBackupAt`, `lastRestoreAt`) |

- **Migration `v1 → v2` (`GymLogDB`)**: preserva todos os índices da v1 e normaliza registros existentes sem `trackingMode`, `section` ou campos de tempo/cardio, preenchendo `trackingMode: 'reps'` nos exercícios/rotinas/logs, `section: 'main'` nas rotinas e sessões, e `durationSec: null`, `speedKmh: null`, `inclinePct: null` nas séries legadas.
- **Seed (`CURRENT_SEED_VERSION = '7'`)**: definido em [`src/db/seed.ts`](../src/db/seed.ts), inclui os templates `WARMUP_TEMPLATES` e `COOLDOWN_TEMPLATES` (`upper` e `lower`) nas rotinas A/B/C/D padrão e upgrades incrementais (`v1..v6 → v7`) que adicionam novos exercícios de `Cardio/Mobilidade`, atualizam `trackingMode: 'time'` em isométricos intocados e renovam rotinas padrão intocadas preservando edições e notas do usuário.

### Seções de Treino e Modos de Série

- **Seções (`WorkoutSection`)**: cada exercício em `RoutineExercise` e `WorkoutExerciseLog` pertence a `'warmup'` (Aquecimento), `'main'` (Treino Principal) ou `'cooldown'` (Volta à Calma).
- **Modos de acompanhamento (`TrackingMode`)**:
  - `'reps'`: carga (`weightKg`) e repetições (`reps`).
  - `'time'`: duração em segundos (`durationSec`), com carga opcional (`weightKg`) para isometrias com peso.
  - `'cardio'`: duração em segundos (`durationSec`), velocidade opcional (`speedKmh`) e inclinação opcional (`inclinePct`).
- **Isolamento das estatísticas principais**: em [`src/utils/workoutStats.ts`](../src/utils/workoutStats.ts), `computeSessionTotals`, `computeRecentPRs` e `getExerciseProgressSeries` consideram **apenas** exercícios da seção `'main'` (e `computeRecentPRs` / `getExerciseProgressSeries` também ignoram itens `'cardio'`), mantendo `warmup` e `cooldown` fora de volume total, recordes pessoais e gráficos de força. Séries concluídas de aquecimento/volta à calma são resumidas separadamente por `computeSectionSummary`.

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

## 3. Formato do Backup JSON (`schemaVersion: 2`)

Implementado em [`src/db/backup.ts`](../src/db/backup.ts):

```json
{
  "app": "gymlog-pwa",
  "schemaVersion": 2,
  "exportedAt": "2026-11-30T09:00:00.000Z",
  "data": {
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
- `exportBackup` emite sempre `schemaVersion: 2` (`CURRENT_BACKUP_SCHEMA_VERSION = 2`), preservando `section`, `trackingMode`, `durationSec`, `speedKmh` e `inclinePct`.
- `parseAndValidateBackup` aceita tanto `schemaVersion: 2` quanto backups legados `schemaVersion: 1`, validando `app === 'gymlog-pwa'` e todas as coleções obrigatórias.
- `normalizeBackupPayload` (aplicado em `parseAndValidateBackup` e `restoreBackup`) preenche os defaults da v2 em backups `schemaVersion: 1` (`trackingMode: 'reps'`, `section: 'main'`, `durationSec: null`, `speedKmh: null`, `inclinePct: null`).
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
