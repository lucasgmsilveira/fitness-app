import 'fake-indexeddb/auto';
import Dexie, { type Table } from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GymLogDB } from '../src/db/database';
import {
  appendTendonSuggestionsToRoutine,
  applyStarterRoutinesABCD,
  CURRENT_SEED_VERSION,
  ensureInitialSeed,
  INITIAL_EXERCISES,
  INITIAL_GOAL,
  INITIAL_FOODS,
  SEED_TIMESTAMP_V1,
  SEED_TIMESTAMP_V4,
  SEED_TIMESTAMP_V7,
  SEED_TIMESTAMP_V8,
  TENDON_BLOCK_SUGGESTIONS,
} from '../src/db/seed';
import {
  CURRENT_BACKUP_SCHEMA_VERSION,
  exportBackup,
  parseAndValidateBackup,
  restoreBackup,
} from '../src/db/backup';

let testDb: GymLogDB;

beforeEach(async () => {
  testDb = new GymLogDB(`GymLogTest-${crypto.randomUUID()}`);
  await testDb.open();
});

afterEach(async () => {
  await testDb.delete();
});

describe('Seed A/B/C/D, exportação e restauração JSON no IndexedDB', () => {
  it('migra as duas remadas do catálogo v4 preservando notas pessoais', async () => {
    await ensureInitialSeed(testDb);
    await testDb.exercises.delete('ex-remada-maquina-aberta');
    await testDb.exercises.update('ex-remada-apoiada', {
      name: 'Remada Apoiada no Peito', equipment: 'Máquina', notes: 'Meu ajuste do banco',
    });
    await testDb.appMeta.put({ key: 'seedVersion', value: '4' });
    await ensureInitialSeed(testDb);
    expect(await testDb.exercises.get('ex-remada-apoiada')).toMatchObject({
      name: 'Remada Apoiada no Banco', equipment: 'Halteres', notes: 'Meu ajuste do banco',
    });
    expect(await testDb.exercises.get('ex-remada-maquina-aberta')).toMatchObject({ equipment: 'Máquina' });
  });

  it('migra a meta nutricional padrão v9 intocada e preserva meta editada', async () => {
    await ensureInitialSeed(testDb);
    const legacy = {
      id: 'default', calories: 2200, protein: 150, carbs: 240, fat: 70, waterMl: 3000,
      updatedAt: SEED_TIMESTAMP_V1,
    };
    await testDb.nutritionGoals.put(legacy);
    await testDb.appMeta.put({ key: 'seedVersion', value: '9' });
    await ensureInitialSeed(testDb);
    expect(await testDb.nutritionGoals.get('default')).toMatchObject({
      calories: 2900, protein: 115, carbs: 430, fat: 80, waterMl: 3000,
    });
    expect(INITIAL_GOAL.protein * 4 + INITIAL_GOAL.carbs * 4 + INITIAL_GOAL.fat * 9).toBe(2900);

    const edited = { ...legacy, calories: 2500, updatedAt: '2026-11-25T10:00:00.000Z' };
    await testDb.nutritionGoals.put(edited);
    await testDb.appMeta.put({ key: 'seedVersion', value: '9' });
    await ensureInitialSeed(testDb);
    expect(await testDb.nutritionGoals.get('default')).toEqual(edited);
  });

  it('popula catálogo completo e as 4 rotinas A/B/C/D de forma idempotente', async () => {
    await ensureInitialSeed(testDb);
    const firstCount = await testDb.exercises.count();
    const routines = await testDb.routines.toArray();
    const version = await testDb.appMeta.get('seedVersion');

    expect(firstCount).toBe(INITIAL_EXERCISES.length);
    expect(routines.map((r) => r.id).sort()).toEqual([
      'rt-treino-a',
      'rt-treino-b',
      'rt-treino-c',
      'rt-treino-d',
    ]);
    expect(version?.value).toBe(CURRENT_SEED_VERSION);

    await ensureInitialSeed(testDb);
    expect(await testDb.exercises.count()).toBe(firstCount);
  });

  it('atualiza banco v1 intocado para rotinas A/B/C/D sem perder dados, e preserva rotinas editadas', async () => {
    // Cenário 1: banco v1 intocado
    await testDb.appMeta.put({ key: 'seeded', value: 'true' });
    await testDb.routines.bulkPut([
      {
        id: 'rt-treino-a',
        name: 'Treino A antigo',
        order: 0,
        updatedAt: SEED_TIMESTAMP_V1,
        exercises: [],
      },
      {
        id: 'rt-treino-b',
        name: 'Treino B antigo',
        order: 1,
        updatedAt: SEED_TIMESTAMP_V1,
        exercises: [],
      },
    ]);

    await ensureInitialSeed(testDb);
    const upgradedRoutines = await testDb.routines.toArray();
    expect(upgradedRoutines).toHaveLength(4);
    expect(await testDb.exercises.count()).toBe(INITIAL_EXERCISES.length);

    // Cenário 2: banco com rotina personalizada + sessão registrada
    await testDb.appMeta.delete('seedVersion');
    await testDb.routines.clear();
    await testDb.routines.put({
      id: 'rt-custom',
      name: 'Minha Rotina Custom',
      order: 0,
      updatedAt: '2026-11-22T20:00:00.000Z',
      exercises: [],
    });
    await testDb.workoutSessions.put({
      id: 'ws-1',
      routineName: 'Minha Rotina Custom',
      status: 'completed',
      date: '2026-11-22',
      startedAt: '2026-11-22T18:00:00.000Z',
      durationSec: 1800,
      exercises: [],
      totalVolumeKg: 1000,
      totalReps: 50,
      totalSets: 5,
      lumbarScore: 0,
    });

    await ensureInitialSeed(testDb);
    const preservedRoutines = await testDb.routines.toArray();
    expect(preservedRoutines).toHaveLength(1);
    expect(preservedRoutines[0].id).toBe('rt-custom');

    // applyStarterRoutinesABCD carrega as 4 rotinas mantendo histórico
    await applyStarterRoutinesABCD(testDb);
    expect(await testDb.routines.count()).toBe(4);
    expect(await testDb.workoutSessions.count()).toBe(1);
  });

  it('atualiza rotinas padrão v3 intocadas para Superiores/Inferiores atuais (v7) com warmup/cooldown e novos exercícios', async () => {
    await testDb.appMeta.put({ key: 'seeded', value: 'true' });
    await testDb.appMeta.put({ key: 'seedVersion', value: '3' });
    await testDb.routines.bulkPut([
      { id: 'rt-treino-a', name: 'Treino A — Peito e Tríceps', order: 0, updatedAt: SEED_TIMESTAMP_V1, exercises: [] },
      { id: 'rt-treino-b', name: 'Treino B — Costas e Bíceps', order: 1, updatedAt: SEED_TIMESTAMP_V1, exercises: [] },
      { id: 'rt-treino-c', name: 'Treino C — Pernas e Core', order: 2, updatedAt: SEED_TIMESTAMP_V1, exercises: [] },
      { id: 'rt-treino-d', name: 'Treino D — Ombros, Trapézio e Core', order: 3, updatedAt: SEED_TIMESTAMP_V1, exercises: [] },
    ]);

    await ensureInitialSeed(testDb);

    const upgraded = await testDb.routines.orderBy('order').toArray();
    expect(upgraded.map((r) => r.name)).toEqual([
      'Treino A — Superiores 1',
      'Treino B — Inferiores 1 + Braços',
      'Treino C — Superiores 2',
      'Treino D — Inferiores 2 + Braços',
    ]);
    expect(upgraded.every((r) => r.updatedAt === SEED_TIMESTAMP_V7)).toBe(true);
    expect(
      upgraded.every(
        (r) =>
          r.exercises.some((e) => e.section === 'warmup') &&
          r.exercises.some((e) => e.section === 'main') &&
          r.exercises.some((e) => e.section === 'cooldown')
      )
    ).toBe(true);
    expect(await testDb.exercises.get('ex-remada-convergente-unilateral')).toBeDefined();
    expect(await testDb.exercises.get('ex-triceps-testa-halter')).toBeDefined();
    expect(await testDb.exercises.get('ex-cadeira-adutora')).toBeDefined();
  });

  it('atualiza catálogo de alimentos v2 para v3 preservando itens customizados e editados pelo usuário', async () => {
    await testDb.appMeta.put({ key: 'seeded', value: 'true' });
    await testDb.appMeta.put({ key: 'seedVersion', value: '2' });

    await testDb.foods.bulkPut([
      // Item padrão v2 intocado (sem categoria/fonte) -> deve ser enriquecido
      {
        id: 'fd-frango',
        name: 'Peito de Frango Grelhado',
        servingLabel: '100g',
        servingGrams: 100,
        calories: 159,
        protein: 32,
        carbs: 0,
        fat: 2.5,
        createdAt: SEED_TIMESTAMP_V1,
      },
      // Item padrão v2 editado pelo usuário (isCustom: true) -> deve ser preservado
      {
        id: 'fd-arroz',
        name: 'Meu Arroz Especial',
        servingLabel: '150g',
        servingGrams: 150,
        calories: 200,
        protein: 4,
        carbs: 44,
        fat: 0.5,
        isCustom: true,
        createdAt: SEED_TIMESTAMP_V1,
      },
      // Alimento customizado criado pelo usuário -> deve ser preservado
      {
        id: 'fd-custom-1',
        name: 'Xis da Esquina',
        servingLabel: '1 unidade (400g)',
        servingGrams: 400,
        calories: 980,
        protein: 45,
        carbs: 80,
        fat: 52,
        isCustom: true,
        createdAt: '2026-11-22T20:00:00.000Z',
      },
    ]);

    await ensureInitialSeed(testDb);

    expect(await testDb.foods.count()).toBe(INITIAL_FOODS.length + 1);
    const enrichedFrango = await testDb.foods.get('fd-frango');
    expect(enrichedFrango?.category).toBe('Aves, Peixes e Ovos');
    expect(enrichedFrango?.source).toBe('TACO 4ª ed.');

    const preservedArroz = await testDb.foods.get('fd-arroz');
    expect(preservedArroz?.name).toBe('Meu Arroz Especial');
    expect(preservedArroz?.calories).toBe(200);

    const preservedCustom = await testDb.foods.get('fd-custom-1');
    expect(preservedCustom?.name).toBe('Xis da Esquina');

    const cacetinho = await testDb.foods.get('fd-cacetinho');
    expect(cacetinho?.isRegionalRS).toBe(true);
  });

  it('atualiza banco v5 para v6 adicionando os 28 novos exercícios e preservando edições/customizados', async () => {
    await ensureInitialSeed(testDb);
    await testDb.exercises.delete('ex-flexao-punho-halter');
    await testDb.exercises.delete('ex-rotacao-externa-polia');
    await testDb.exercises.delete('ex-gato-camelo');
    await testDb.exercises.delete('ex-agach-goblet');
    await testDb.exercises.update('ex-supino-halter', { notes: 'Nota personalizada do usuário' });
    await testDb.exercises.put({
      id: 'ex-custom-user',
      name: 'Exercício Personalizado',
      muscleGroup: 'Outro',
      equipment: 'Livre',
      defaultRestSec: 60,
      isCustom: true,
      createdAt: '2026-11-28T10:00:00.000Z',
    });
    await testDb.appMeta.put({ key: 'seedVersion', value: '5' });

    await ensureInitialSeed(testDb);

    expect(await testDb.exercises.count()).toBe(INITIAL_EXERCISES.length + 1);
    expect(await testDb.exercises.get('ex-flexao-punho-halter')).toBeDefined();
    expect(await testDb.exercises.get('ex-rotacao-externa-polia')).toBeDefined();
    expect(await testDb.exercises.get('ex-gato-camelo')).toBeDefined();
    expect(await testDb.exercises.get('ex-agach-goblet')).toBeDefined();
    expect((await testDb.exercises.get('ex-supino-halter'))?.notes).toBe('Nota personalizada do usuário');
    expect((await testDb.exercises.get('ex-custom-user'))?.name).toBe('Exercício Personalizado');
    expect((await testDb.appMeta.get('seedVersion'))?.value).toBe(CURRENT_SEED_VERSION);
  });

  it('exporta, valida e restaura dados substituindo registros anteriores atomicamente', async () => {
    await ensureInitialSeed(testDb);

    await testDb.dailyCheckins.put({
      date: '2026-11-22',
      weightKg: 71.4,
      lumbarScore: 1,
      updatedAt: '2026-11-22T12:00:00.000Z',
    });

    const exported = await exportBackup(testDb);
    const rawJson = JSON.stringify(exported);

    const parsed = parseAndValidateBackup(rawJson);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.summary.dailyCheckinsCount).toBe(1);

    await testDb.dailyCheckins.put({
      date: '2026-11-23',
      weightKg: 80,
      updatedAt: '2026-11-23T12:00:00.000Z',
    });
    expect(await testDb.dailyCheckins.count()).toBe(2);

    await restoreBackup(testDb, parsed.payload);

    const checkins = await testDb.dailyCheckins.toArray();
    expect(checkins).toHaveLength(1);
    expect(checkins[0].weightKg).toBe(71.4);
  });

  it('rejeita JSON inválido, app incompatível ou schemaVersion desconhecida', () => {
    expect(parseAndValidateBackup('não é json').ok).toBe(false);
    expect(
      parseAndValidateBackup(JSON.stringify({ app: 'outro', schemaVersion: 1, data: {} })).ok
    ).toBe(false);
    expect(
      parseAndValidateBackup(
        JSON.stringify({ app: 'gymlog-pwa', schemaVersion: 99, data: {} })
      ).ok
    ).toBe(false);
  });

  it('executa migration real do Dexie v1 para v2 normalizando registros legados', async () => {
    class LegacyV1DB extends Dexie {
      exercises!: Table<Record<string, unknown>, string>;
      routines!: Table<Record<string, unknown>, string>;
      workoutSessions!: Table<Record<string, unknown>, string>;
      foods!: Table<Record<string, unknown>, string>;
      mealEntries!: Table<Record<string, unknown>, string>;
      nutritionGoals!: Table<Record<string, unknown>, string>;
      dailyCheckins!: Table<Record<string, unknown>, string>;
      appMeta!: Table<Record<string, unknown>, string>;

      constructor(name: string) {
        super(name);
        this.version(1).stores({
          exercises: 'id, name, muscleGroup',
          routines: 'id, order, name',
          workoutSessions: 'id, status, date, startedAt, routineId',
          foods: 'id, name',
          mealEntries: 'id, date, mealType, [date+mealType]',
          nutritionGoals: 'id',
          dailyCheckins: 'date',
          appMeta: 'key',
        });
      }
    }

    const dbName = `GymLogMigrationTest-${crypto.randomUUID()}`;
    const legacyDb = new LegacyV1DB(dbName);
    await legacyDb.open();
    await legacyDb.exercises.put({
      id: 'ex-v1',
      name: 'Supino Legado',
      muscleGroup: 'Peito',
      equipment: 'Halteres',
      defaultRestSec: 90,
      createdAt: SEED_TIMESTAMP_V1,
    });
    await legacyDb.routines.put({
      id: 'rt-v1',
      name: 'Rotina Legada',
      order: 0,
      updatedAt: SEED_TIMESTAMP_V1,
      exercises: [
        {
          exerciseId: 'ex-v1',
          targetSets: 3,
          targetReps: '8-12',
          restSec: 90,
        },
      ],
    });
    await legacyDb.workoutSessions.put({
      id: 'ws-v1',
      routineId: 'rt-v1',
      routineName: 'Rotina Legada',
      status: 'completed',
      date: '2026-11-20',
      startedAt: '2026-11-20T10:00:00.000Z',
      durationSec: 1800,
      totalVolumeKg: 600,
      totalReps: 30,
      totalSets: 3,
      lumbarScore: 1,
      exercises: [
        {
          id: 'we-v1',
          exerciseId: 'ex-v1',
          exerciseName: 'Supino Legado',
          equipment: 'Halteres',
          sets: [
            {
              id: 'set-v1',
              weightKg: 20,
              reps: 10,
              intensity: 'M',
              rir: 2,
              completed: true,
            },
          ],
        },
      ],
    });
    legacyDb.close();

    const migratedDb = new GymLogDB(dbName);
    try {
      await migratedDb.open();
      expect(migratedDb.verno).toBe(3);

      const prog = await migratedDb.programs.get('prog-abcd');
      expect(prog).toMatchObject({
        id: 'prog-abcd',
        name: 'Programa ABCD',
        isActive: true,
        isArchived: false,
      });

      const ex = await migratedDb.exercises.get('ex-v1');
      expect(ex?.trackingMode).toBe('reps');

      const rt = await migratedDb.routines.get('rt-v1');
      expect(rt?.programId).toBe('prog-abcd');
      expect(rt?.exercises[0]).toMatchObject({
        exerciseId: 'ex-v1',
        section: 'main',
        trackingMode: 'reps',
      });

      const ws = await migratedDb.workoutSessions.get('ws-v1');
      expect(ws).toMatchObject({
        id: 'ws-v1',
        routineId: 'rt-v1',
        routineName: 'Rotina Legada',
        status: 'completed',
        totalVolumeKg: 600,
        totalReps: 30,
        totalSets: 3,
      });
      expect(ws?.exercises[0]).toMatchObject({
        id: 'we-v1',
        section: 'main',
        trackingMode: 'reps',
      });
      expect(ws?.exercises[0].sets[0]).toMatchObject({
        id: 'set-v1',
        weightKg: 20,
        reps: 10,
        durationSec: null,
        speedKmh: null,
        inclinePct: null,
      });
    } finally {
      await migratedDb.delete();
    }
  });

  it('exporta backup schemaVersion 2 preservando campos de seção, tempo e cardio após restoreBackup', async () => {
    await ensureInitialSeed(testDb);
    await testDb.workoutSessions.put({
      id: 'ws-v2',
      routineId: 'rt-treino-a',
      routineName: 'Treino A — Superiores 1',
      status: 'completed',
      date: '2026-11-30',
      startedAt: '2026-11-30T08:00:00.000Z',
      durationSec: 2700,
      totalVolumeKg: 400,
      totalReps: 20,
      totalSets: 2,
      lumbarScore: 0,
      exercises: [
        {
          id: 'we-wu',
          exerciseId: 'ex-esteira-caminhada',
          exerciseName: 'Esteira (Caminhada / Inclinada)',
          equipment: 'Esteira',
          section: 'warmup',
          trackingMode: 'cardio',
          targetDurationSec: 300,
          sets: [
            {
              id: 's-wu',
              weightKg: null,
              reps: null,
              durationSec: 300,
              speedKmh: 5.5,
              inclinePct: 2,
              intensity: 'L',
              rir: null,
              completed: true,
            },
          ],
        },
        {
          id: 'we-cd',
          exerciseId: 'ex-alongamento-peitoral',
          exerciseName: 'Alongamento de Peitoral na Parede',
          equipment: 'Peso corporal',
          section: 'cooldown',
          trackingMode: 'time',
          targetDurationSec: 30,
          sets: [
            {
              id: 's-cd',
              weightKg: null,
              reps: null,
              durationSec: 30,
              speedKmh: null,
              inclinePct: null,
              intensity: 'L',
              rir: null,
              completed: true,
            },
          ],
        },
      ],
    });

    const exported = await exportBackup(testDb);
    expect(exported.schemaVersion).toBe(CURRENT_BACKUP_SCHEMA_VERSION);
    expect(exported.schemaVersion).toBe(3);
    expect(exported.data.programs.length).toBeGreaterThanOrEqual(1);

    const parsed = parseAndValidateBackup(JSON.stringify(exported));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    await testDb.workoutSessions.clear();
    await restoreBackup(testDb, parsed.payload);

    const restoredSession = await testDb.workoutSessions.get('ws-v2');
    expect(restoredSession?.exercises[0]).toMatchObject({
      section: 'warmup',
      trackingMode: 'cardio',
    });
    expect(restoredSession?.exercises[0].sets[0]).toMatchObject({
      durationSec: 300,
      speedKmh: 5.5,
      inclinePct: 2,
    });
    expect(restoredSession?.exercises[1]).toMatchObject({
      section: 'cooldown',
      trackingMode: 'time',
    });
    expect(restoredSession?.exercises[1].sets[0]).toMatchObject({
      durationSec: 30,
      speedKmh: null,
      inclinePct: null,
    });

    const restoredRoutine = await testDb.routines.get('rt-treino-a');
    expect(restoredRoutine?.exercises[0]).toMatchObject({
      exerciseId: 'ex-esteira-caminhada',
      section: 'warmup',
      trackingMode: 'cardio',
    });
  });

  it('aceita backup legado schemaVersion 1 e preenche defaults v2 em parseAndValidateBackup e restoreBackup', async () => {
    const legacyBackup = {
      app: 'gymlog-pwa',
      schemaVersion: 1,
      exportedAt: '2026-11-25T12:00:00.000Z',
      data: {
        exercises: [
          {
            id: 'ex-legacy',
            name: 'Supino Legado',
            muscleGroup: 'Peito',
            equipment: 'Halteres',
            defaultRestSec: 90,
            createdAt: SEED_TIMESTAMP_V1,
          },
        ],
        routines: [
          {
            id: 'rt-legacy',
            name: 'Treino Legado',
            order: 0,
            updatedAt: SEED_TIMESTAMP_V1,
            exercises: [
              {
                exerciseId: 'ex-legacy',
                targetSets: 3,
                targetReps: '10',
                restSec: 90,
              },
            ],
          },
        ],
        workoutSessions: [
          {
            id: 'ws-legacy',
            routineId: 'rt-legacy',
            routineName: 'Treino Legado',
            status: 'completed',
            date: '2026-11-25',
            startedAt: '2026-11-25T10:00:00.000Z',
            durationSec: 1500,
            totalVolumeKg: 600,
            totalReps: 30,
            totalSets: 3,
            lumbarScore: 1,
            exercises: [
              {
                id: 'we-legacy',
                exerciseId: 'ex-legacy',
                exerciseName: 'Supino Legado',
                equipment: 'Halteres',
                sets: [
                  {
                    id: 'set-legacy',
                    weightKg: 20,
                    reps: 10,
                    intensity: 'M',
                    rir: 2,
                    completed: true,
                  },
                ],
              },
            ],
          },
        ],
        foods: [],
        mealEntries: [],
        nutritionGoals: [],
        dailyCheckins: [],
      },
    };

    const parsed = parseAndValidateBackup(JSON.stringify(legacyBackup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.payload.data.programs).toHaveLength(1);
    expect(parsed.payload.data.programs[0]).toMatchObject({
      id: 'prog-abcd',
      name: 'Programa ABCD',
      isActive: true,
      isArchived: false,
    });
    expect(parsed.payload.data.routines[0].programId).toBe('prog-abcd');
    expect(parsed.payload.data.exercises[0].trackingMode).toBe('reps');
    expect(parsed.payload.data.routines[0].exercises[0]).toMatchObject({
      section: 'main',
      trackingMode: 'reps',
    });
    expect(parsed.payload.data.workoutSessions[0].exercises[0]).toMatchObject({
      section: 'main',
      trackingMode: 'reps',
    });
    expect(parsed.payload.data.workoutSessions[0].exercises[0].sets[0]).toMatchObject({
      durationSec: null,
      speedKmh: null,
      inclinePct: null,
    });

    // Também valida normalização direta ao chamar restoreBackup com payload v1 bruto
    await restoreBackup(testDb, legacyBackup as unknown as Parameters<typeof restoreBackup>[1]);

    const restoredProg = await testDb.programs.get('prog-abcd');
    expect(restoredProg).toMatchObject({
      id: 'prog-abcd',
      name: 'Programa ABCD',
      isActive: true,
      isArchived: false,
    });
    const ex = await testDb.exercises.get('ex-legacy');
    expect(ex?.trackingMode).toBe('reps');
    const rt = await testDb.routines.get('rt-legacy');
    expect(rt?.programId).toBe('prog-abcd');
    expect(rt?.exercises[0]).toMatchObject({ section: 'main', trackingMode: 'reps' });
    const ws = await testDb.workoutSessions.get('ws-legacy');
    expect(ws?.exercises[0]).toMatchObject({ section: 'main', trackingMode: 'reps' });
    expect(ws?.exercises[0].sets[0]).toMatchObject({
      durationSec: null,
      speedKmh: null,
      inclinePct: null,
    });
  });

  it('atualiza seed v6 para v7 adicionando 8 exercícios Cardio/Mobilidade, atualizando isométricos e rotinas intocadas', async () => {
    await ensureInitialSeed(testDb);

    const v7ExerciseIds = [
      'ex-esteira-caminhada',
      'ex-bicicleta-ergometrica',
      'ex-mobilidade-ombros-dinamica',
      'ex-rotacao-toracica',
      'ex-mobilidade-quadril-dinamica',
      'ex-alongamento-peitoral',
      'ex-alongamento-posteriores-deitado',
      'ex-alongamento-gluteo-deitado',
    ];
    await testDb.exercises.bulkDelete(v7ExerciseIds);
    await testDb.exercises.update('ex-prancha', {
      trackingMode: 'reps',
      notes: 'Nota pessoal mantida na prancha',
    });
    await testDb.exercises.update('ex-alongamento-flexor-quadril', {
      trackingMode: 'reps',
    });

    await testDb.routines.bulkPut([
      { id: 'rt-treino-a', name: 'Treino A — Superiores 1', order: 0, updatedAt: SEED_TIMESTAMP_V4, exercises: [] },
      { id: 'rt-treino-b', name: 'Treino B — Inferiores 1 + Braços', order: 1, updatedAt: SEED_TIMESTAMP_V4, exercises: [] },
      { id: 'rt-treino-c', name: 'Treino C — Superiores 2', order: 2, updatedAt: SEED_TIMESTAMP_V4, exercises: [] },
      { id: 'rt-treino-d', name: 'Treino D — Inferiores 2 + Braços', order: 3, updatedAt: SEED_TIMESTAMP_V4, exercises: [] },
    ]);
    await testDb.appMeta.put({ key: 'seedVersion', value: '6' });

    await ensureInitialSeed(testDb);

    for (const id of v7ExerciseIds) {
      const added = await testDb.exercises.get(id);
      expect(added).toBeDefined();
      expect(added?.muscleGroup).toBe('Cardio/Mobilidade');
    }

    const prancha = await testDb.exercises.get('ex-prancha');
    expect(prancha?.trackingMode).toBe('time');
    expect(prancha?.notes).toBe('Nota pessoal mantida na prancha');

    const flexor = await testDb.exercises.get('ex-alongamento-flexor-quadril');
    expect(flexor?.trackingMode).toBe('time');

    const upgradedRoutines = await testDb.routines.orderBy('order').toArray();
    expect(upgradedRoutines).toHaveLength(4);
    expect(upgradedRoutines.every((r) => r.updatedAt === SEED_TIMESTAMP_V7)).toBe(true);
    expect(
      upgradedRoutines.every(
        (r) =>
          r.exercises.some((e) => e.section === 'warmup') &&
          r.exercises.some((e) => e.section === 'cooldown')
      )
    ).toBe(true);
    expect((await testDb.appMeta.get('seedVersion'))?.value).toBe(CURRENT_SEED_VERSION);
  });

  it('no upgrade v6 para v7 preserva rotinas editadas pelo usuário e notas personalizadas de exercícios', async () => {
    await ensureInitialSeed(testDb);
    await testDb.exercises.delete('ex-esteira-caminhada');
    await testDb.exercises.update('ex-supino-halter', {
      notes: 'Nota customizada pelo usuário',
    });
    await testDb.routines.update('rt-treino-a', {
      name: 'Treino A Personalizado',
      updatedAt: '2026-11-29T23:30:00.000Z',
      exercises: [
        {
          exerciseId: 'ex-supino-halter',
          section: 'main',
          trackingMode: 'reps',
          targetSets: 4,
          targetReps: '6-8',
          restSec: 120,
          notes: 'Minha nota na ficha',
        },
      ],
    });
    await testDb.appMeta.put({ key: 'seedVersion', value: '6' });

    await ensureInitialSeed(testDb);

    expect(await testDb.exercises.get('ex-esteira-caminhada')).toBeDefined();
    expect((await testDb.exercises.get('ex-supino-halter'))?.notes).toBe(
      'Nota customizada pelo usuário'
    );

    const customRoutine = await testDb.routines.get('rt-treino-a');
    expect(customRoutine?.name).toBe('Treino A Personalizado');
    expect(customRoutine?.exercises).toHaveLength(1);
    expect(customRoutine?.exercises[0].notes).toBe('Minha nota na ficha');
  });

  it('atualiza seed v7 para v8 adicionando 12 exercícios de tendões sem sobrescrever rotinas nem notas', async () => {
    await ensureInitialSeed(testDb);
    const v8Ids = INITIAL_EXERCISES.filter((e) => e.createdAt === SEED_TIMESTAMP_V8).map((e) => e.id);
    expect(v8Ids).toHaveLength(12);

    await testDb.exercises.bulkDelete(v8Ids);
    await testDb.exercises.update('ex-supino-halter', { notes: 'Ajuste pessoal v7' });
    await testDb.routines.update('rt-treino-b', {
      name: 'Treino B Editado pelo Usuário',
      updatedAt: '2026-11-30T10:00:00.000Z',
    });
    await testDb.appMeta.put({ key: 'seedVersion', value: '7' });

    await ensureInitialSeed(testDb);

    expect(await testDb.exercises.count()).toBe(INITIAL_EXERCISES.length);
    expect(await testDb.exercises.get('ex-wall-sit-isometrico')).toMatchObject({
      tendonProtocol: 'isometric',
      trackingMode: 'time',
      defaultDurationSec: 45,
    });
    expect(await testDb.exercises.get('ex-panturrilha-excentrica-step')).toMatchObject({
      tendonProtocol: 'eccentric',
      defaultTempo: '1-0-4',
    });
    expect(await testDb.exercises.get('ex-flexora-sentado-hsr')).toMatchObject({
      tendonProtocol: 'hsr',
      defaultTempo: '3-0-3',
    });
    expect((await testDb.exercises.get('ex-supino-halter'))?.notes).toBe('Ajuste pessoal v7');
    expect((await testDb.routines.get('rt-treino-b'))?.name).toBe('Treino B Editado pelo Usuário');
    expect((await testDb.appMeta.get('seedVersion'))?.value).toBe(CURRENT_SEED_VERSION);
  });

  it('anexa sugestões de tendões sem duplicar nem sobrescrever e preserva protocolo/cadência no backup', async () => {
    await ensureInitialSeed(testDb);
    const routineB = (await testDb.routines.get('rt-treino-b'))!;
    const initialCount = routineB.exercises.length;

    const firstAppend = appendTendonSuggestionsToRoutine(
      routineB,
      TENDON_BLOCK_SUGGESTIONS.B.exercises
    );
    expect(firstAppend.addedCount).toBe(3);
    expect(firstAppend.routine.exercises).toHaveLength(initialCount + 3);
    const lastIndex = firstAppend.routine.exercises.length - 1;
    expect(firstAppend.routine.exercises[lastIndex].section).toBe('cooldown');

    const secondAppend = appendTendonSuggestionsToRoutine(
      firstAppend.routine,
      TENDON_BLOCK_SUGGESTIONS.B.exercises
    );
    expect(secondAppend.addedCount).toBe(0);

    await testDb.routines.put(firstAppend.routine);
    await testDb.workoutSessions.put({
      id: 'ws-tendon-backup',
      routineId: 'rt-treino-b',
      routineName: routineB.name,
      status: 'completed',
      date: '2026-11-30',
      startedAt: '2026-11-30T12:00:00.000Z',
      durationSec: 1800,
      totalVolumeKg: 300,
      totalReps: 12,
      totalSets: 2,
      lumbarScore: 0,
      exercises: [
        {
          id: 'we-hsr',
          exerciseId: 'ex-flexora-sentado-hsr',
          exerciseName: 'Cadeira Flexora Sentado HSR',
          equipment: 'Máquina',
          section: 'main',
          trackingMode: 'reps',
          tendonProtocol: 'hsr',
          tempo: '3-0-3',
          sets: [{ id: 's1', weightKg: 25, reps: 12, intensity: 'M', rir: 2, completed: true }],
        },
      ],
    });

    const exported = await exportBackup(testDb);
    const parsed = parseAndValidateBackup(JSON.stringify(exported));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    await testDb.routines.clear();
    await testDb.workoutSessions.clear();
    await restoreBackup(testDb, parsed.payload);

    const restoredEx = await testDb.exercises.get('ex-panturrilha-sentado-hsr');
    expect(restoredEx?.tendonProtocol).toBe('hsr');
    expect(restoredEx?.defaultTempo).toBe('3-0-3');

    const restoredWs = await testDb.workoutSessions.get('ws-tendon-backup');
    expect(restoredWs?.exercises[0]).toMatchObject({
      tendonProtocol: 'hsr',
      tempo: '3-0-3',
    });
  });
});
