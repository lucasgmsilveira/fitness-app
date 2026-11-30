import Dexie, { type Table } from 'dexie';
import type {
  AppMeta,
  DailyCheckin,
  Exercise,
  FoodItem,
  MealEntry,
  NutritionGoal,
  Routine,
  WorkoutSession,
} from './types';

export class GymLogDB extends Dexie {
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
  }
}

export const db = new GymLogDB();
