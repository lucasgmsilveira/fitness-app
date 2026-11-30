import 'fake-indexeddb/auto';
import Dexie, { type Table } from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GymLogDB } from '../src/db/database';
import {
  archiveProgram,
  createProgram,
  deleteProgramPermanently,
  duplicateProgram,
  moveRoutineInProgram,
  reorderProgramRoutines,
  setActiveProgram,
  unarchiveProgram,
} from '../src/db/programs';
import {
  applyStarterRoutinesABCD,
  CURRENT_SEED_VERSION,
  ensureInitialSeed,
  INITIAL_EXERCISES,
  INITIAL_FOODS,
  INITIAL_GOAL,
  INITIAL_PROGRAM,
  INITIAL_ROUTINES,
  resetDatabase,
  SEED_TIMESTAMP_V1,
  SEED_TIMESTAMP_V4,
} from '../src/db/seed';
import {
  CURRENT_BACKUP_SCHEMA_VERSION,
  exportBackup,
  parseAndValidateBackup,
  restoreBackup,
} from '../src/db/backup';
import {
  DEFAULT_PROGRAM_ID,
  DEFAULT_PROGRAM_NAME,
  type BackupPayload,
  type Routine,
  type WorkoutProgram,
  type WorkoutSession,
} from '../src/db/types';
import { getSuggestedNextRoutine } from '../src/utils/workoutStats';

let testDb: GymLogDB;

beforeEach(async () => {
  testDb = new GymLogDB(`GymLogProgramsTest-${crypto.randomUUID()}`);
  await testDb.open();
});

afterEach(async () => {
  await testDb.delete();
});

function makeRoutine(overrides: Partial<Routine> & { id: string; name: string }): Routine {
  return {
    order: 0,
    exercises: [
      {
        exerciseId: 'ex-supino-halter',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '8-12',
        restSec: 90,
      },
    ],
    updatedAt: '2026-11-30T10:00:00.000Z',
    ...overrides,
  };
}

function makeCompletedSession(
  overrides: Partial<WorkoutSession> & { id: string; date: string; startedAt: string }
): WorkoutSession {
  return {
    routineName: 'Treino',
    status: 'completed',
    finishedAt: overrides.startedAt,
    durationSec: 2400,
    exercises: [],
    totalVolumeKg: 1000,
    totalReps: 40,
    totalSets: 4,
    lumbarScore: 0,
    ...overrides,
  };
}

describe('Programas de treino, migrations, lifecycle e sugestões', () => {
  it('1. executa migration real Dexie v2 -> v3 criando Programa ABCD e vinculando rotinas preservando histórico', async () => {
    class LegacyV2DB extends Dexie {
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
        this.version(2).stores({});
      }
    }

    const dbName = `GymLogMigrationV2ToV3-${crypto.randomUUID()}`;
    const legacyDb = new LegacyV2DB(dbName);
    await legacyDb.open();

    await legacyDb.exercises.put({
      id: 'ex-hsr-legado',
      name: 'Flexora HSR',
      muscleGroup: 'Pernas',
      equipment: 'Máquina',
      defaultRestSec: 120,
      trackingMode: 'reps',
      tendonProtocol: 'hsr',
      defaultTempo: '3-0-3',
      createdAt: SEED_TIMESTAMP_V1,
    });

    await legacyDb.routines.bulkPut([
      {
        id: 'rt-v2-a',
        name: 'Rotina v2 Completa',
        order: 0,
        updatedAt: '2026-11-29T12:00:00.000Z',
        exercises: [
          {
            exerciseId: 'ex-esteira-caminhada',
            section: 'warmup',
            trackingMode: 'cardio',
            targetSets: 1,
            targetReps: '5 min',
            targetDurationSec: 300,
            targetSpeedKmh: 5,
            targetInclinePct: 1,
            restSec: 30,
          },
          {
            exerciseId: 'ex-hsr-legado',
            section: 'main',
            trackingMode: 'reps',
            targetSets: 3,
            targetReps: '12',
            tempo: '3-0-3',
            restSec: 120,
          },
          {
            exerciseId: 'ex-prancha',
            section: 'cooldown',
            trackingMode: 'time',
            targetSets: 1,
            targetReps: '45s',
            targetDurationSec: 45,
            restSec: 30,
          },
        ],
      },
      {
        id: 'rt-v2-b',
        name: 'Rotina v2 Secundária',
        order: 1,
        updatedAt: '2026-11-29T13:00:00.000Z',
        exercises: [
          {
            exerciseId: 'ex-wall-sit-isometrico',
            section: 'main',
            trackingMode: 'time',
            targetSets: 4,
            targetReps: '45s',
            targetDurationSec: 45,
            restSec: 90,
          },
        ],
      },
    ]);

    await legacyDb.workoutSessions.put({
      id: 'ws-v2-hist',
      routineId: 'rt-v2-a',
      routineName: 'Rotina v2 Completa',
      status: 'completed',
      date: '2026-11-29',
      startedAt: '2026-11-29T18:00:00.000Z',
      finishedAt: '2026-11-29T18:45:00.000Z',
      durationSec: 2700,
      totalVolumeKg: 720,
      totalReps: 36,
      totalSets: 3,
      lumbarScore: 0,
      exercises: [
        {
          id: 'we-v2-1',
          exerciseId: 'ex-hsr-legado',
          exerciseName: 'Flexora HSR',
          equipment: 'Máquina',
          section: 'main',
          trackingMode: 'reps',
          tendonProtocol: 'hsr',
          tempo: '3-0-3',
          sets: [
            {
              id: 's-v2-1',
              weightKg: 20,
              reps: 12,
              durationSec: null,
              speedKmh: null,
              inclinePct: null,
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

      const programs = await migratedDb.programs.toArray();
      expect(programs).toHaveLength(1);
      expect(programs[0]).toMatchObject({
        id: DEFAULT_PROGRAM_ID,
        name: DEFAULT_PROGRAM_NAME,
        isActive: true,
        isArchived: false,
      });

      const rtA = await migratedDb.routines.get('rt-v2-a');
      const rtB = await migratedDb.routines.get('rt-v2-b');
      expect(rtA?.programId).toBe(DEFAULT_PROGRAM_ID);
      expect(rtB?.programId).toBe(DEFAULT_PROGRAM_ID);
      expect(rtA?.exercises[0]).toMatchObject({
        section: 'warmup',
        trackingMode: 'cardio',
        targetDurationSec: 300,
        targetSpeedKmh: 5,
        targetInclinePct: 1,
      });
      expect(rtA?.exercises[1]).toMatchObject({
        section: 'main',
        trackingMode: 'reps',
        tempo: '3-0-3',
      });
      expect(rtA?.exercises[2]).toMatchObject({
        section: 'cooldown',
        trackingMode: 'time',
        targetDurationSec: 45,
      });

      const ex = await migratedDb.exercises.get('ex-hsr-legado');
      expect(ex?.tendonProtocol).toBe('hsr');

      const ws = await migratedDb.workoutSessions.get('ws-v2-hist');
      expect(ws).toMatchObject({
        id: 'ws-v2-hist',
        routineId: 'rt-v2-a',
        status: 'completed',
        totalVolumeKg: 720,
      });
      expect(ws?.exercises[0]).toMatchObject({
        tendonProtocol: 'hsr',
        tempo: '3-0-3',
      });
    } finally {
      await migratedDb.delete();
    }
  });

  it('2. upgrade de seed v8 -> v9 preserva múltiplos programas e rotinas editadas, e atualiza defaults intocados v1..v4', async () => {
    // Parte A: múltiplos programas e rotinas editadas no v8 -> v9
    await ensureInitialSeed(testDb);
    const secondProg = await createProgram(testDb, {
      name: 'Programa Hipertrofia 2',
      setActive: true,
    });

    await testDb.routines.update('rt-treino-a', {
      name: 'Treino A Editado',
      updatedAt: '2026-11-30T15:00:00.000Z',
    });
    const secondRoutine = makeRoutine({
      id: 'rt-prog2-1',
      programId: secondProg.id,
      name: 'Upper Customizado',
      order: 0,
    });
    await testDb.routines.put(secondRoutine);
    await testDb.appMeta.put({ key: 'seedVersion', value: '8' });

    await ensureInitialSeed(testDb);

    const programsAfter = await testDb.programs.toArray();
    expect(programsAfter).toHaveLength(2);
    expect(programsAfter.find((p) => p.id === DEFAULT_PROGRAM_ID)).toBeDefined();
    expect(programsAfter.find((p) => p.id === secondProg.id)?.isActive).toBe(true);
    expect((await testDb.routines.get('rt-treino-a'))?.name).toBe('Treino A Editado');
    expect((await testDb.routines.get('rt-prog2-1'))?.name).toBe('Upper Customizado');
    expect((await testDb.appMeta.get('seedVersion'))?.value).toBe(CURRENT_SEED_VERSION);

    // Parte B: defaults intocados v1, v2/v3 e v4 com programa único padrão atualizam sem quebrar
    const cases = [
      {
        label: 'v1',
        seedVersion: '1',
        routines: [
          makeRoutine({ id: 'rt-treino-a', name: 'Treino A v1', order: 0, updatedAt: SEED_TIMESTAMP_V1 }),
          makeRoutine({ id: 'rt-treino-b', name: 'Treino B v1', order: 1, updatedAt: SEED_TIMESTAMP_V1 }),
        ],
      },
      {
        label: 'v2/v3',
        seedVersion: '3',
        routines: [
          makeRoutine({ id: 'rt-treino-a', name: 'A v3', order: 0, updatedAt: SEED_TIMESTAMP_V1 }),
          makeRoutine({ id: 'rt-treino-b', name: 'B v3', order: 1, updatedAt: SEED_TIMESTAMP_V1 }),
          makeRoutine({ id: 'rt-treino-c', name: 'C v3', order: 2, updatedAt: SEED_TIMESTAMP_V1 }),
          makeRoutine({ id: 'rt-treino-d', name: 'D v3', order: 3, updatedAt: SEED_TIMESTAMP_V1 }),
        ],
      },
      {
        label: 'v4',
        seedVersion: '4',
        routines: [
          makeRoutine({ id: 'rt-treino-a', name: 'A v4', order: 0, updatedAt: SEED_TIMESTAMP_V4 }),
          makeRoutine({ id: 'rt-treino-b', name: 'B v4', order: 1, updatedAt: SEED_TIMESTAMP_V4 }),
          makeRoutine({ id: 'rt-treino-c', name: 'C v4', order: 2, updatedAt: SEED_TIMESTAMP_V4 }),
          makeRoutine({ id: 'rt-treino-d', name: 'D v4', order: 3, updatedAt: SEED_TIMESTAMP_V4 }),
        ],
      },
    ];

    for (const c of cases) {
      const isoDb = new GymLogDB(`GymLogUntouched-${c.label}-${crypto.randomUUID()}`);
      try {
        await isoDb.open();
        await isoDb.appMeta.put({ key: 'seeded', value: 'true' });
        await isoDb.appMeta.put({ key: 'seedVersion', value: c.seedVersion });
        await isoDb.routines.bulkPut(c.routines);

        await ensureInitialSeed(isoDb);

        const progs = await isoDb.programs.toArray();
        expect(progs).toHaveLength(1);
        expect(progs[0]).toMatchObject({
          id: DEFAULT_PROGRAM_ID,
          isActive: true,
          isArchived: false,
        });

        const upgraded = await isoDb.routines.orderBy('order').toArray();
        expect(upgraded).toHaveLength(4);
        expect(upgraded.map((r) => r.id)).toEqual(INITIAL_ROUTINES.map((r) => r.id));
        expect(upgraded.every((r) => r.programId === DEFAULT_PROGRAM_ID)).toBe(true);
        expect((await isoDb.appMeta.get('seedVersion'))?.value).toBe(CURRENT_SEED_VERSION);
      } finally {
        await isoDb.delete();
      }
    }
  });

  it('3. applyStarterRoutinesABCD com 2 programas ativa prog-abcd e preserva o 2º programa, rotinas e sessões', async () => {
    await ensureInitialSeed(testDb);
    const secondProg = await createProgram(testDb, {
      name: 'Programa Secundário',
      setActive: true,
    });
    const customRoutine = makeRoutine({
      id: 'rt-sec-1',
      programId: secondProg.id,
      name: 'Full Body Secundário',
      order: 0,
    });
    await testDb.routines.put(customRoutine);

    const session = makeCompletedSession({
      id: 'ws-keep-1',
      programId: secondProg.id,
      programName: secondProg.name,
      routineId: customRoutine.id,
      routineName: customRoutine.name,
      date: '2026-11-30',
      startedAt: '2026-11-30T09:00:00.000Z',
    });
    await testDb.workoutSessions.put(session);

    await applyStarterRoutinesABCD(testDb);

    const progAbcd = await testDb.programs.get(DEFAULT_PROGRAM_ID);
    const progSec = await testDb.programs.get(secondProg.id);
    expect(progAbcd).toMatchObject({ isActive: true, isArchived: false });
    expect(progSec).toMatchObject({ isActive: false, isArchived: false });

    const abcdRoutines = await testDb.routines.where('programId').equals(DEFAULT_PROGRAM_ID).toArray();
    expect(abcdRoutines.map((r) => r.id).sort()).toEqual(
      INITIAL_ROUTINES.map((r) => r.id).sort()
    );

    const secRoutines = await testDb.routines.where('programId').equals(secondProg.id).toArray();
    expect(secRoutines).toHaveLength(1);
    expect(secRoutines[0]).toMatchObject({
      id: 'rt-sec-1',
      name: 'Full Body Secundário',
      programId: secondProg.id,
    });

    const sessions = await testDb.workoutSessions.toArray();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].id).toBe('ws-keep-1');
  });

  it('4. resetDatabase(db, true) restaura seed inicial e resetDatabase(db, false) zera programas e rotinas', async () => {
    await ensureInitialSeed(testDb);
    await createProgram(testDb, { name: 'Extra', setActive: true });
    await testDb.workoutSessions.put(
      makeCompletedSession({
        id: 'ws-to-clear',
        date: '2026-11-30',
        startedAt: '2026-11-30T10:00:00.000Z',
      })
    );

    await resetDatabase(testDb, true);

    const programsWithSeed = await testDb.programs.toArray();
    const routinesWithSeed = await testDb.routines.toArray();
    expect(programsWithSeed).toHaveLength(1);
    expect(programsWithSeed[0]).toMatchObject({
      id: INITIAL_PROGRAM.id,
      name: INITIAL_PROGRAM.name,
      isActive: true,
      isArchived: false,
    });
    expect(routinesWithSeed).toHaveLength(4);
    expect(routinesWithSeed.every((r) => r.programId === INITIAL_PROGRAM.id)).toBe(true);
    expect(await testDb.exercises.count()).toBe(INITIAL_EXERCISES.length);
    expect(await testDb.foods.count()).toBe(INITIAL_FOODS.length);
    expect(await testDb.workoutSessions.count()).toBe(0);

    await resetDatabase(testDb, false);

    expect(await testDb.programs.count()).toBe(0);
    expect(await testDb.routines.count()).toBe(0);
    expect(await testDb.exercises.count()).toBe(0);
    expect(await testDb.workoutSessions.count()).toBe(0);
    expect(await testDb.nutritionGoals.get('default')).toMatchObject({ id: INITIAL_GOAL.id });
  });

  it('5. valida e restaura backup legado schemaVersion 2 sem programs preservando todos os campos v2', async () => {
    const v2Backup = {
      app: 'gymlog-pwa',
      schemaVersion: 2,
      exportedAt: '2026-11-30T11:00:00.000Z',
      data: {
        exercises: [
          {
            id: 'ex-v2-hsr',
            name: 'Panturrilha HSR',
            muscleGroup: 'Pernas',
            equipment: 'Máquina',
            defaultRestSec: 120,
            trackingMode: 'reps',
            tendonProtocol: 'hsr',
            defaultTempo: '3-0-3',
            createdAt: SEED_TIMESTAMP_V1,
          },
          {
            id: 'ex-v2-iso',
            name: 'Wall Sit',
            muscleGroup: 'Pernas',
            equipment: 'Peso corporal',
            defaultRestSec: 90,
            trackingMode: 'time',
            tendonProtocol: 'isometric',
            defaultDurationSec: 45,
            createdAt: SEED_TIMESTAMP_V1,
          },
        ],
        routines: [
          {
            id: 'rt-v2-legacy',
            name: 'Treino v2 Completo',
            order: 0,
            updatedAt: '2026-11-30T08:00:00.000Z',
            exercises: [
              {
                exerciseId: 'ex-esteira-caminhada',
                section: 'warmup',
                trackingMode: 'cardio',
                targetSets: 1,
                targetReps: '5 min',
                targetDurationSec: 300,
                targetSpeedKmh: 5.2,
                targetInclinePct: 2,
                restSec: 30,
              },
              {
                exerciseId: 'ex-v2-hsr',
                section: 'main',
                trackingMode: 'reps',
                targetSets: 3,
                targetReps: '10',
                tempo: '3-0-3',
                restSec: 120,
              },
              {
                exerciseId: 'ex-v2-iso',
                section: 'cooldown',
                trackingMode: 'time',
                targetSets: 2,
                targetReps: '45s',
                targetDurationSec: 45,
                restSec: 60,
              },
            ],
          },
        ],
        workoutSessions: [
          {
            id: 'ws-v2-legacy',
            routineId: 'rt-v2-legacy',
            routineName: 'Treino v2 Completo',
            status: 'completed',
            date: '2026-11-30',
            startedAt: '2026-11-30T09:00:00.000Z',
            durationSec: 2100,
            totalVolumeKg: 500,
            totalReps: 20,
            totalSets: 2,
            lumbarScore: 0,
            exercises: [
              {
                id: 'we-v2-wu',
                exerciseId: 'ex-esteira-caminhada',
                exerciseName: 'Esteira',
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
                    speedKmh: 5.2,
                    inclinePct: 2,
                    intensity: 'L',
                    rir: null,
                    completed: true,
                  },
                ],
              },
              {
                id: 'we-v2-hsr',
                exerciseId: 'ex-v2-hsr',
                exerciseName: 'Panturrilha HSR',
                equipment: 'Máquina',
                section: 'main',
                trackingMode: 'reps',
                tendonProtocol: 'hsr',
                tempo: '3-0-3',
                sets: [
                  {
                    id: 's-hsr',
                    weightKg: 25,
                    reps: 10,
                    durationSec: null,
                    speedKmh: null,
                    inclinePct: null,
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

    const parsed = parseAndValidateBackup(JSON.stringify(v2Backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.summary.programsCount).toBe(1);
    expect(parsed.payload.data.programs[0]).toMatchObject({
      id: DEFAULT_PROGRAM_ID,
      name: DEFAULT_PROGRAM_NAME,
      isActive: true,
      isArchived: false,
    });
    expect(parsed.payload.data.routines[0].programId).toBe(DEFAULT_PROGRAM_ID);

    await restoreBackup(testDb, parsed.payload);

    const restoredProg = await testDb.programs.get(DEFAULT_PROGRAM_ID);
    expect(restoredProg).toMatchObject({
      id: DEFAULT_PROGRAM_ID,
      name: DEFAULT_PROGRAM_NAME,
      isActive: true,
      isArchived: false,
    });

    const restoredRt = await testDb.routines.get('rt-v2-legacy');
    expect(restoredRt?.programId).toBe(DEFAULT_PROGRAM_ID);
    expect(restoredRt?.exercises[0]).toMatchObject({
      section: 'warmup',
      trackingMode: 'cardio',
      targetDurationSec: 300,
      targetSpeedKmh: 5.2,
      targetInclinePct: 2,
    });
    expect(restoredRt?.exercises[1]).toMatchObject({
      section: 'main',
      trackingMode: 'reps',
      tempo: '3-0-3',
    });
    expect(restoredRt?.exercises[2]).toMatchObject({
      section: 'cooldown',
      trackingMode: 'time',
      targetDurationSec: 45,
    });

    const restoredEx = await testDb.exercises.get('ex-v2-hsr');
    expect(restoredEx?.tendonProtocol).toBe('hsr');

    const restoredWs = await testDb.workoutSessions.get('ws-v2-legacy');
    expect(restoredWs?.exercises[0].sets[0]).toMatchObject({
      durationSec: 300,
      speedKmh: 5.2,
      inclinePct: 2,
    });
    expect(restoredWs?.exercises[1]).toMatchObject({
      tendonProtocol: 'hsr',
      tempo: '3-0-3',
    });
  });

  it('6. exporta e restaura backup schemaVersion 3 preservando múltiplos programas, estados, rotinas e sessões com programId/programName', async () => {
    const programs: WorkoutProgram[] = [
      {
        id: 'prog-1',
        name: 'Programa Ativo',
        description: 'Foco principal',
        isActive: true,
        isArchived: false,
        createdAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-30T10:00:00.000Z',
      },
      {
        id: 'prog-2',
        name: 'Programa Inativo',
        isActive: false,
        isArchived: false,
        createdAt: '2026-11-10T10:00:00.000Z',
        updatedAt: '2026-11-30T10:00:00.000Z',
      },
      {
        id: 'prog-3',
        name: 'Programa Arquivado',
        isActive: false,
        isArchived: true,
        createdAt: '2026-10-01T10:00:00.000Z',
        updatedAt: '2026-11-20T10:00:00.000Z',
      },
    ];
    await testDb.programs.bulkPut(programs);
    await testDb.routines.bulkPut([
      makeRoutine({ id: 'rt-p1', programId: 'prog-1', name: 'Rotina P1', order: 0 }),
      makeRoutine({ id: 'rt-p2', programId: 'prog-2', name: 'Rotina P2', order: 0 }),
      makeRoutine({ id: 'rt-p3', programId: 'prog-3', name: 'Rotina P3', order: 0 }),
    ]);
    await testDb.workoutSessions.bulkPut([
      makeCompletedSession({
        id: 'ws-p1',
        programId: 'prog-1',
        programName: 'Programa Ativo',
        routineId: 'rt-p1',
        routineName: 'Rotina P1',
        date: '2026-11-29',
        startedAt: '2026-11-29T10:00:00.000Z',
      }),
      makeCompletedSession({
        id: 'ws-p3',
        programId: 'prog-3',
        programName: 'Programa Arquivado',
        routineId: 'rt-p3',
        routineName: 'Rotina P3',
        date: '2026-10-15',
        startedAt: '2026-10-15T10:00:00.000Z',
      }),
    ]);

    const exported = await exportBackup(testDb);
    expect(exported.schemaVersion).toBe(CURRENT_BACKUP_SCHEMA_VERSION);
    expect(exported.schemaVersion).toBe(3);
    expect(exported.data.programs).toHaveLength(3);

    const parsed = parseAndValidateBackup(JSON.stringify(exported));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.summary.programsCount).toBe(3);

    // Restaura em um banco diferente (ou após limpar) para comprovar round-trip completo
    await testDb.programs.clear();
    await testDb.routines.clear();
    await testDb.workoutSessions.clear();

    await restoreBackup(testDb, parsed.payload);

    expect(await testDb.programs.get('prog-1')).toMatchObject({
      name: 'Programa Ativo',
      isActive: true,
      isArchived: false,
    });
    expect(await testDb.programs.get('prog-2')).toMatchObject({
      name: 'Programa Inativo',
      isActive: false,
      isArchived: false,
    });
    expect(await testDb.programs.get('prog-3')).toMatchObject({
      name: 'Programa Arquivado',
      isActive: false,
      isArchived: true,
    });

    expect((await testDb.routines.get('rt-p1'))?.programId).toBe('prog-1');
    expect((await testDb.routines.get('rt-p2'))?.programId).toBe('prog-2');
    expect((await testDb.routines.get('rt-p3'))?.programId).toBe('prog-3');

    expect(await testDb.workoutSessions.get('ws-p1')).toMatchObject({
      programId: 'prog-1',
      programName: 'Programa Ativo',
    });
    expect(await testDb.workoutSessions.get('ws-p3')).toMatchObject({
      programId: 'prog-3',
      programName: 'Programa Arquivado',
    });

    // Valida também rejeição quando schemaVersion 3 vem sem coleção programs
    const invalidV3: Omit<BackupPayload, 'data'> & { data: Record<string, unknown> } = {
      app: 'gymlog-pwa',
      schemaVersion: 3,
      exportedAt: '2026-11-30T11:00:00.000Z',
      data: {
        exercises: [],
        routines: [],
        workoutSessions: [],
        foods: [],
        mealEntries: [],
        nutritionGoals: [],
        dailyCheckins: [],
      },
    };
    expect(parseAndValidateBackup(JSON.stringify(invalidV3)).ok).toBe(false);
  });

  it('7. duplicateProgram cria cópia profunda independente sem afetar prog-abcd nem suas rotinas/exercícios', async () => {
    await ensureInitialSeed(testDb);
    const originalSnapshot = await testDb.routines
      .where('programId')
      .equals(DEFAULT_PROGRAM_ID)
      .sortBy('order');

    const { program: copyProgram, routines: copyRoutines } = await duplicateProgram(
      testDb,
      DEFAULT_PROGRAM_ID,
      {
        name: 'Programa ABCD (Cópia)',
        description: 'Versão experimental',
        setActive: false,
      }
    );

    expect(copyProgram.id).not.toBe(DEFAULT_PROGRAM_ID);
    expect(copyProgram.isActive).toBe(false);
    expect(copyRoutines).toHaveLength(originalSnapshot.length);

    const originalIds = new Set(originalSnapshot.map((r) => r.id));
    for (const copyRt of copyRoutines) {
      expect(originalIds.has(copyRt.id)).toBe(false);
      expect(copyRt.programId).toBe(copyProgram.id);
    }

    // Mutar referências em memória e persistir alterações/remoções na cópia
    copyRoutines[0].exercises[0].notes = 'Nota alterada apenas na cópia';
    copyRoutines[0].exercises.push({
      exerciseId: 'ex-prancha',
      section: 'cooldown',
      trackingMode: 'time',
      targetSets: 2,
      targetReps: '60s',
      targetDurationSec: 60,
      restSec: 45,
    });
    await testDb.routines.put({
      ...copyRoutines[0],
      name: 'Treino A da Cópia Renomeado',
      order: 2,
      updatedAt: '2026-11-30T19:00:00.000Z',
    });
    await testDb.routines.put({
      ...copyRoutines[2],
      order: 0,
      updatedAt: '2026-11-30T19:00:00.000Z',
    });
    await testDb.routines.delete(copyRoutines[3].id);

    const originalAfter = await testDb.routines
      .where('programId')
      .equals(DEFAULT_PROGRAM_ID)
      .sortBy('order');
    expect(originalAfter).toEqual(originalSnapshot);
    expect((await testDb.programs.get(DEFAULT_PROGRAM_ID))?.isActive).toBe(true);
  });

  it('8. gerencia lifecycle completo: switch active, archive, unarchive e deleteProgramPermanently', async () => {
    await ensureInitialSeed(testDb);
    const progB = await createProgram(testDb, { name: 'Programa B', setActive: false });
    await testDb.programs.update(progB.id, { createdAt: '2026-11-30T18:01:00.000Z' });
    const progC = await createProgram(testDb, { name: 'Programa C', setActive: false });
    await testDb.programs.update(progC.id, { createdAt: '2026-11-30T18:02:00.000Z' });

    await testDb.routines.bulkPut([
      makeRoutine({ id: 'rt-b1', programId: progB.id, name: 'B1', order: 0 }),
      makeRoutine({ id: 'rt-c1', programId: progC.id, name: 'C1', order: 0 }),
    ]);

    // Switch ativo ida e volta mantém apenas 1 ativo e todas as rotinas intactas
    await setActiveProgram(testDb, progB.id);
    let allProgs = await testDb.programs.toArray();
    expect(allProgs.filter((p) => p.isActive).map((p) => p.id)).toEqual([progB.id]);
    expect(await testDb.routines.where('programId').equals(DEFAULT_PROGRAM_ID).count()).toBe(4);

    await setActiveProgram(testDb, DEFAULT_PROGRAM_ID);
    allProgs = await testDb.programs.toArray();
    expect(allProgs.filter((p) => p.isActive).map((p) => p.id)).toEqual([DEFAULT_PROGRAM_ID]);

    // Arquivar o programa ativo promove o próximo não arquivado (mais antigo)
    await archiveProgram(testDb, DEFAULT_PROGRAM_ID);
    expect(await testDb.programs.get(DEFAULT_PROGRAM_ID)).toMatchObject({
      isArchived: true,
      isActive: false,
    });
    expect(await testDb.programs.get(progB.id)).toMatchObject({
      isArchived: false,
      isActive: true,
    });

    // Arquivar todos deixa 0 ativos
    await archiveProgram(testDb, progB.id);
    await archiveProgram(testDb, progC.id);
    allProgs = await testDb.programs.toArray();
    expect(allProgs.every((p) => p.isArchived && !p.isActive)).toBe(true);

    // Desarquivar quando não há nenhum ativo promove automaticamente o desarquivado
    await unarchiveProgram(testDb, progC.id);
    expect(await testDb.programs.get(progC.id)).toMatchObject({
      isArchived: false,
      isActive: true,
    });

    // Desarquivar quando já existe outro ativo mantém o recém-desarquivado inativo
    await unarchiveProgram(testDb, progB.id);
    expect(await testDb.programs.get(progB.id)).toMatchObject({
      isArchived: false,
      isActive: false,
    });
    expect((await testDb.programs.get(progC.id))?.isActive).toBe(true);

    // deleteProgramPermanently remove apenas programa + rotinas, promove próximo e preserva sessões
    await testDb.workoutSessions.put(
      makeCompletedSession({
        id: 'ws-prog-c',
        programId: progC.id,
        programName: progC.name,
        routineId: 'rt-c1',
        routineName: 'C1',
        date: '2026-11-30',
        startedAt: '2026-11-30T11:00:00.000Z',
      })
    );

    await deleteProgramPermanently(testDb, progC.id);

    expect(await testDb.programs.get(progC.id)).toBeUndefined();
    expect(await testDb.routines.get('rt-c1')).toBeUndefined();
    expect(await testDb.routines.get('rt-b1')).toBeDefined();
    expect(await testDb.programs.get(progB.id)).toMatchObject({
      isArchived: false,
      isActive: true,
    });
    expect(await testDb.workoutSessions.get('ws-prog-c')).toMatchObject({
      id: 'ws-prog-c',
      programId: progC.id,
      programName: progC.name,
    });
  });

  it('9. moveRoutineInProgram e reorderProgramRoutines reordenam apenas o programa alvo mantendo order 0..n-1', async () => {
    const progA = await createProgram(testDb, { name: 'Programa A', setActive: true });
    const progB = await createProgram(testDb, { name: 'Programa B', setActive: false });

    await testDb.routines.bulkPut([
      makeRoutine({ id: 'rt-a0', programId: progA.id, name: 'A0', order: 0 }),
      makeRoutine({ id: 'rt-a1', programId: progA.id, name: 'A1', order: 1 }),
      makeRoutine({ id: 'rt-b0', programId: progB.id, name: 'B0', order: 0 }),
      makeRoutine({ id: 'rt-b1', programId: progB.id, name: 'B1', order: 1 }),
      makeRoutine({ id: 'rt-b2', programId: progB.id, name: 'B2', order: 2 }),
    ]);

    // Move B0 para baixo -> [B1, B0, B2]
    await moveRoutineInProgram(testDb, progB.id, 'rt-b0', 1);
    let bRoutines = (await testDb.routines.where('programId').equals(progB.id).toArray()).sort(
      (a, b) => a.order - b.order
    );
    expect(bRoutines.map((r) => [r.id, r.order])).toEqual([
      ['rt-b1', 0],
      ['rt-b0', 1],
      ['rt-b2', 2],
    ]);

    // Limite superior/inferior não altera ordem
    await moveRoutineInProgram(testDb, progB.id, 'rt-b1', -1);
    await moveRoutineInProgram(testDb, progB.id, 'rt-b2', 1);
    bRoutines = (await testDb.routines.where('programId').equals(progB.id).toArray()).sort(
      (a, b) => a.order - b.order
    );
    expect(bRoutines.map((r) => [r.id, r.order])).toEqual([
      ['rt-b1', 0],
      ['rt-b0', 1],
      ['rt-b2', 2],
    ]);

    // Reordenação explícita -> [B2, B0, B1]
    await reorderProgramRoutines(testDb, progB.id, ['rt-b2', 'rt-b0', 'rt-b1']);
    bRoutines = (await testDb.routines.where('programId').equals(progB.id).toArray()).sort(
      (a, b) => a.order - b.order
    );
    expect(bRoutines.map((r) => [r.id, r.order])).toEqual([
      ['rt-b2', 0],
      ['rt-b0', 1],
      ['rt-b1', 2],
    ]);

    // Programa A permanece intocado
    const aRoutines = (await testDb.routines.where('programId').equals(progA.id).toArray()).sort(
      (a, b) => a.order - b.order
    );
    expect(aRoutines.map((r) => [r.id, r.order])).toEqual([
      ['rt-a0', 0],
      ['rt-a1', 1],
    ]);
  });

  it('10. getSuggestedNextRoutine cobre first, rotação A->B->C->D->A, sessão legada sem programId, fallback, filtro de programa e programa vazio', () => {
    const abcdRoutines: Routine[] = [
      makeRoutine({ id: 'rt-a', programId: 'prog-1', name: 'A', order: 0 }),
      makeRoutine({ id: 'rt-b', programId: 'prog-1', name: 'B', order: 1 }),
      makeRoutine({ id: 'rt-c', programId: 'prog-1', name: 'C', order: 2 }),
      makeRoutine({ id: 'rt-d', programId: 'prog-1', name: 'D', order: 3 }),
    ];

    // Programa vazio -> null
    expect(getSuggestedNextRoutine('prog-1', [], [])).toBeNull();

    // Primeiro treino (sem sessões concluídas; sessão ativa deve ser ignorada)
    const activeOnly: WorkoutSession = {
      ...makeCompletedSession({
        id: 'ws-active',
        programId: 'prog-1',
        routineId: 'rt-a',
        date: '2026-11-30',
        startedAt: '2026-11-30T10:00:00.000Z',
      }),
      status: 'active',
    };
    expect(getSuggestedNextRoutine('prog-1', abcdRoutines, [activeOnly])).toMatchObject({
      routine: abcdRoutines[0],
      lastCompletedSession: null,
      reason: 'first',
    });

    // Rotação A -> B -> C -> D -> A
    const afterA = makeCompletedSession({
      id: 'ws-a',
      programId: 'prog-1',
      routineId: 'rt-a',
      date: '2026-11-26',
      startedAt: '2026-11-26T10:00:00.000Z',
    });
    expect(getSuggestedNextRoutine('prog-1', abcdRoutines, [afterA])).toMatchObject({
      routine: abcdRoutines[1],
      reason: 'rotation',
    });

    const afterB = makeCompletedSession({
      id: 'ws-b',
      programId: 'prog-1',
      routineId: 'rt-b',
      date: '2026-11-27',
      startedAt: '2026-11-27T10:00:00.000Z',
    });
    expect(getSuggestedNextRoutine('prog-1', abcdRoutines, [afterA, afterB])).toMatchObject({
      routine: abcdRoutines[2],
      reason: 'rotation',
    });

    const afterC = makeCompletedSession({
      id: 'ws-c',
      programId: 'prog-1',
      routineId: 'rt-c',
      date: '2026-11-28',
      startedAt: '2026-11-28T10:00:00.000Z',
    });
    expect(getSuggestedNextRoutine('prog-1', abcdRoutines, [afterA, afterB, afterC])).toMatchObject({
      routine: abcdRoutines[3],
      reason: 'rotation',
    });

    const afterD = makeCompletedSession({
      id: 'ws-d',
      programId: 'prog-1',
      routineId: 'rt-d',
      date: '2026-11-29',
      startedAt: '2026-11-29T10:00:00.000Z',
    });
    expect(
      getSuggestedNextRoutine('prog-1', abcdRoutines, [afterA, afterB, afterC, afterD])
    ).toMatchObject({
      routine: abcdRoutines[0],
      reason: 'rotation',
    });

    // Sessão legada sem programId casada via routineId
    const legacySession = makeCompletedSession({
      id: 'ws-legacy',
      routineId: 'rt-b',
      date: '2026-11-30',
      startedAt: '2026-11-30T08:00:00.000Z',
    });
    expect(getSuggestedNextRoutine('prog-1', abcdRoutines, [legacySession])).toMatchObject({
      routine: abcdRoutines[2],
      lastCompletedSession: legacySession,
      reason: 'rotation',
    });

    // Sessões de outro programa devem ser ignoradas mesmo sendo mais recentes
    const otherProgramSession = makeCompletedSession({
      id: 'ws-other-prog',
      programId: 'prog-2',
      routineId: 'rt-other',
      date: '2026-12-01',
      startedAt: '2026-12-01T12:00:00.000Z',
    });
    expect(
      getSuggestedNextRoutine('prog-1', abcdRoutines, [afterB, otherProgramSession])
    ).toMatchObject({
      routine: abcdRoutines[2],
      lastCompletedSession: afterB,
      reason: 'rotation',
    });

    // Fallback quando a rotina da última sessão do programa foi removida
    const deletedRoutineSession = makeCompletedSession({
      id: 'ws-deleted-rt',
      programId: 'prog-1',
      routineId: 'rt-removida',
      date: '2026-12-02',
      startedAt: '2026-12-02T12:00:00.000Z',
    });
    expect(
      getSuggestedNextRoutine('prog-1', abcdRoutines, [afterB, deletedRoutineSession])
    ).toMatchObject({
      routine: abcdRoutines[0],
      lastCompletedSession: deletedRoutineSession,
      reason: 'fallback',
    });
  });
});
