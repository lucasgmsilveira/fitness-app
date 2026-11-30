import type { GymLogDB } from './database';
import {
  DEFAULT_PROGRAM_DESCRIPTION,
  DEFAULT_PROGRAM_ID,
  DEFAULT_PROGRAM_NAME,
  type BackupPayload,
  type WorkoutProgram,
} from './types';
import { getLocalDateString } from '../utils/date';

export const CURRENT_BACKUP_SCHEMA_VERSION = 3 as const;

export interface BackupSummary {
  exportedAt: string;
  programsCount: number;
  exercisesCount: number;
  routinesCount: number;
  workoutSessionsCount: number;
  foodsCount: number;
  mealEntriesCount: number;
  dailyCheckinsCount: number;
}

export type BackupParseResult =
  | { ok: true; payload: BackupPayload; summary: BackupSummary }
  | { ok: false; error: string };

function pickTargetProgramId(programs: WorkoutProgram[]): string | undefined {
  const active = programs.find((p) => !p.isArchived && p.isActive);
  if (active) return active.id;
  const nonArchived = programs
    .filter((p) => !p.isArchived)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  return nonArchived[0]?.id ?? programs[0]?.id;
}

export function normalizeBackupPayload(candidate: BackupPayload): BackupPayload {
  const data = candidate.data;
  const exportedAt =
    typeof candidate.exportedAt === 'string'
      ? candidate.exportedAt
      : new Date().toISOString();

  const rawRoutines = data.routines ?? [];
  let programs: WorkoutProgram[] = (data.programs ?? []).map((p) => {
    const isArchived = Boolean(p.isArchived);
    return {
      ...p,
      isArchived,
      isActive: !isArchived && Boolean(p.isActive),
      createdAt: typeof p.createdAt === 'string' ? p.createdAt : exportedAt,
      updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : exportedAt,
    };
  });

  let seenActive = false;
  programs = programs.map((p) => {
    if (!p.isActive) return p;
    if (!seenActive) {
      seenActive = true;
      return p;
    }
    return { ...p, isActive: false };
  });

  if (programs.length === 0 && rawRoutines.length > 0) {
    programs = [
      {
        id: DEFAULT_PROGRAM_ID,
        name: DEFAULT_PROGRAM_NAME,
        description: DEFAULT_PROGRAM_DESCRIPTION,
        isActive: true,
        isArchived: false,
        createdAt: exportedAt,
        updatedAt: exportedAt,
      },
    ];
  } else if (programs.length > 0 && !programs.some((p) => p.isActive && !p.isArchived)) {
    const firstNonArchived = programs
      .filter((p) => !p.isArchived)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))[0];
    if (firstNonArchived) {
      programs = programs.map((p) =>
        p.id === firstNonArchived.id ? { ...p, isActive: true } : p
      );
    }
  }

  const programIds = new Set(programs.map((p) => p.id));
  const fallbackProgramId = pickTargetProgramId(programs);

  return {
    ...candidate,
    exportedAt,
    data: {
      ...data,
      programs,
      exercises: (data.exercises ?? []).map((ex) => ({
        ...ex,
        trackingMode: ex.trackingMode ?? 'reps',
      })),
      routines: rawRoutines.map((rt) => {
        const resolvedProgramId =
          rt.programId && programIds.has(rt.programId)
            ? rt.programId
            : fallbackProgramId;
        return {
          ...rt,
          ...(resolvedProgramId !== undefined ? { programId: resolvedProgramId } : {}),
          exercises: (rt.exercises ?? []).map((item) => ({
            ...item,
            section: item.section ?? 'main',
            trackingMode: item.trackingMode ?? 'reps',
          })),
        };
      }),
      workoutSessions: (data.workoutSessions ?? []).map((ws) => ({
        ...ws,
        exercises: (ws.exercises ?? []).map((ex) => ({
          ...ex,
          section: ex.section ?? 'main',
          trackingMode: ex.trackingMode ?? 'reps',
          sets: (ex.sets ?? []).map((s) => ({
            ...s,
            durationSec: s.durationSec ?? null,
            speedKmh: s.speedKmh ?? null,
            inclinePct: s.inclinePct ?? null,
          })),
        })),
      })),
      foods: [...(data.foods ?? [])],
      mealEntries: [...(data.mealEntries ?? [])],
      nutritionGoals: [...(data.nutritionGoals ?? [])],
      dailyCheckins: [...(data.dailyCheckins ?? [])],
    },
  };
}

export async function exportBackup(db: GymLogDB): Promise<BackupPayload> {
  const [
    programs,
    exercises,
    routines,
    workoutSessions,
    foods,
    mealEntries,
    nutritionGoals,
    dailyCheckins,
  ] = await Promise.all([
    db.programs.toArray(),
    db.exercises.toArray(),
    db.routines.toArray(),
    db.workoutSessions.toArray(),
    db.foods.toArray(),
    db.mealEntries.toArray(),
    db.nutritionGoals.toArray(),
    db.dailyCheckins.toArray(),
  ]);

  const exportedAt = new Date().toISOString();
  await db.appMeta.put({ key: 'lastBackupAt', value: exportedAt });

  return {
    app: 'gymlog-pwa',
    schemaVersion: CURRENT_BACKUP_SCHEMA_VERSION,
    exportedAt,
    data: {
      programs,
      exercises,
      routines,
      workoutSessions,
      foods,
      mealEntries,
      nutritionGoals,
      dailyCheckins,
    },
  };
}

export function downloadBackupFile(payload: BackupPayload): string {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const filename = `gymlog-backup-${getLocalDateString()}.json`;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  // Captura a API no momento da chamada: o timer não depende do global ainda existir/estar igual depois.
  const urlApi = URL;
  setTimeout(() => urlApi.revokeObjectURL(url), 1000);

  return filename;
}

export function parseAndValidateBackup(rawJson: string): BackupParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'O arquivo selecionado não é um JSON válido.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Estrutura de backup inválida.' };
  }

  const candidate = parsed as Record<string, unknown>;
  if (candidate.app !== 'gymlog-pwa') {
    return {
      ok: false,
      error: 'Este arquivo não pertence ao aplicativo GymLog (campo "app" incompatível).',
    };
  }

  if (
    candidate.schemaVersion !== 1 &&
    candidate.schemaVersion !== 2 &&
    candidate.schemaVersion !== 3
  ) {
    return {
      ok: false,
      error: `Versão de backup não suportada: ${String(candidate.schemaVersion)}.`,
    };
  }

  if (!candidate.data || typeof candidate.data !== 'object') {
    return { ok: false, error: 'O campo "data" está ausente ou inválido no backup.' };
  }

  const data = candidate.data as Record<string, unknown>;
  const requiredArrays = [
    'exercises',
    'routines',
    'workoutSessions',
    'foods',
    'mealEntries',
    'nutritionGoals',
    'dailyCheckins',
  ] as const;

  for (const key of requiredArrays) {
    if (!Array.isArray(data[key])) {
      return {
        ok: false,
        error: `Coleção "${key}" ausente ou em formato inválido no arquivo de backup.`,
      };
    }
  }

  if (candidate.schemaVersion === 3) {
    if (!Array.isArray(data.programs)) {
      return {
        ok: false,
        error: 'Coleção "programs" ausente ou em formato inválido no arquivo de backup.',
      };
    }
  } else if (data.programs !== undefined && !Array.isArray(data.programs)) {
    return {
      ok: false,
      error: 'Coleção "programs" em formato inválido no arquivo de backup.',
    };
  }

  const payload = normalizeBackupPayload(candidate as unknown as BackupPayload);
  const summary: BackupSummary = {
    exportedAt: payload.exportedAt,
    programsCount: payload.data.programs.length,
    exercisesCount: payload.data.exercises.length,
    routinesCount: payload.data.routines.length,
    workoutSessionsCount: payload.data.workoutSessions.length,
    foodsCount: payload.data.foods.length,
    mealEntriesCount: payload.data.mealEntries.length,
    dailyCheckinsCount: payload.data.dailyCheckins.length,
  };

  return { ok: true, payload, summary };
}

export async function restoreBackup(db: GymLogDB, payload: BackupPayload): Promise<void> {
  const normalized = normalizeBackupPayload(payload);

  await db.transaction(
    'rw',
    [
      db.programs,
      db.exercises,
      db.routines,
      db.workoutSessions,
      db.foods,
      db.mealEntries,
      db.nutritionGoals,
      db.dailyCheckins,
      db.appMeta,
    ],
    async () => {
      await Promise.all([
        db.programs.clear(),
        db.exercises.clear(),
        db.routines.clear(),
        db.workoutSessions.clear(),
        db.foods.clear(),
        db.mealEntries.clear(),
        db.nutritionGoals.clear(),
        db.dailyCheckins.clear(),
      ]);

      const { data } = normalized;
      if (data.programs.length) await db.programs.bulkPut(data.programs);
      if (data.exercises.length) await db.exercises.bulkPut(data.exercises);
      if (data.routines.length) await db.routines.bulkPut(data.routines);
      if (data.workoutSessions.length) await db.workoutSessions.bulkPut(data.workoutSessions);
      if (data.foods.length) await db.foods.bulkPut(data.foods);
      if (data.mealEntries.length) await db.mealEntries.bulkPut(data.mealEntries);
      if (data.nutritionGoals.length) await db.nutritionGoals.bulkPut(data.nutritionGoals);
      if (data.dailyCheckins.length) await db.dailyCheckins.bulkPut(data.dailyCheckins);

      await db.appMeta.put({ key: 'seeded', value: 'true' });
      await db.appMeta.put({ key: 'lastRestoreAt', value: new Date().toISOString() });
    }
  );
}
