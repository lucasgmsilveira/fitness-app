import Dexie, { type Table } from 'dexie';
import {
  DEFAULT_PROGRAM_DESCRIPTION,
  DEFAULT_PROGRAM_ID,
  DEFAULT_PROGRAM_NAME,
  type AppMeta,
  type DailyCheckin,
  type Exercise,
  type FoodItem,
  type MealEntry,
  type NutritionGoal,
  type Routine,
  type WorkoutProgram,
  type WorkoutSession,
} from './types';

export class GymLogDB extends Dexie {
  programs!: Table<WorkoutProgram, string>;
  exercises!: Table<Exercise, string>;
  routines!: Table<Routine, string>;
  workoutSessions!: Table<WorkoutSession, string>;
  foods!: Table<FoodItem, string>;
  mealEntries!: Table<MealEntry, string>;
  nutritionGoals!: Table<NutritionGoal, string>;
  dailyCheckins!: Table<DailyCheckin, string>;
  appMeta!: Table<AppMeta, string>;

  constructor(name = 'GymLogDB') {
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

    this.version(2)
      .stores({})
      .upgrade(async (tx) => {
        await Promise.all([
          tx
            .table<Exercise>('exercises')
            .toCollection()
            .modify((ex) => {
              ex.trackingMode = ex.trackingMode ?? 'reps';
            }),
          tx
            .table<Routine>('routines')
            .toCollection()
            .modify((rt) => {
              rt.exercises = (rt.exercises ?? []).map((item) => ({
                ...item,
                section: item.section ?? 'main',
                trackingMode: item.trackingMode ?? 'reps',
              }));
            }),
          tx
            .table<WorkoutSession>('workoutSessions')
            .toCollection()
            .modify((ws) => {
              ws.exercises = (ws.exercises ?? []).map((ex) => ({
                ...ex,
                section: ex.section ?? 'main',
                trackingMode: ex.trackingMode ?? 'reps',
                sets: (ex.sets ?? []).map((s) => ({
                  ...s,
                  durationSec: s.durationSec ?? null,
                  speedKmh: s.speedKmh ?? null,
                  inclinePct: s.inclinePct ?? null,
                })),
              }));
            }),
        ]);
      });

    this.version(3)
      .stores({
        programs: 'id, name, updatedAt',
        routines: 'id, programId, order, name',
        workoutSessions: 'id, status, date, startedAt, routineId, programId',
      })
      .upgrade(async (tx) => {
        const programsTable = tx.table<WorkoutProgram>('programs');
        const routinesTable = tx.table<Routine>('routines');

        const [existingPrograms, existingRoutines] = await Promise.all([
          programsTable.toArray(),
          routinesTable.toArray(),
        ]);

        const activeProgram = existingPrograms.find((p) => p.isActive && !p.isArchived);
        const nonArchivedProgram = existingPrograms.find((p) => !p.isArchived);
        let targetProgramId =
          activeProgram?.id ?? nonArchivedProgram?.id ?? existingPrograms[0]?.id;

        if (existingRoutines.length > 0 && !targetProgramId) {
          const now = new Date().toISOString();
          await programsTable.put({
            id: DEFAULT_PROGRAM_ID,
            name: DEFAULT_PROGRAM_NAME,
            description: DEFAULT_PROGRAM_DESCRIPTION,
            isActive: true,
            isArchived: false,
            createdAt: now,
            updatedAt: now,
          });
          targetProgramId = DEFAULT_PROGRAM_ID;
        }

        if (targetProgramId) {
          await routinesTable.toCollection().modify((rt) => {
            if (!rt.programId) {
              rt.programId = targetProgramId;
            }
          });
        }
      });
  }
}

export const db = new GymLogDB();
