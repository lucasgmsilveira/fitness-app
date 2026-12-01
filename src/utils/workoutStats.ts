import {
  TENDON_PROTOCOL_SHORT_LABELS,
  type Routine,
  type TendonProtocol,
  type TrackingMode,
  type WorkoutExerciseLog,
  type WorkoutSection,
  type WorkoutSession,
  type WorkoutSet,
} from '../db/types';
import { formatDuration, getLocalDateString, parseLocalDate, shiftDateString } from './date';

// Protocolo de tendão é informação de apoio, não alerta: tom neutro para não
// competir com os destaques que importam (estado da série, ação principal).
export const TENDON_PROTOCOL_BADGE_TONES: Record<TendonProtocol, 'neutral'> = {
  isometric: 'neutral',
  eccentric: 'neutral',
  hsr: 'neutral',
};

export type TendonProtocolFilter = 'all' | 'tendons' | TendonProtocol;

export const TENDON_PROTOCOL_FILTERS: { id: TendonProtocolFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'tendons', label: 'Tendões' },
  { id: 'isometric', label: TENDON_PROTOCOL_SHORT_LABELS.isometric },
  { id: 'eccentric', label: TENDON_PROTOCOL_SHORT_LABELS.eccentric },
  { id: 'hsr', label: TENDON_PROTOCOL_SHORT_LABELS.hsr },
];

export function matchesTendonProtocolFilter(
  ex: { tendonProtocol?: TendonProtocol },
  filter: TendonProtocolFilter
): boolean {
  if (filter === 'all') return true;
  if (filter === 'tendons') return Boolean(ex.tendonProtocol);
  return ex.tendonProtocol === filter;
}

export interface SessionTotals {
  totalVolumeKg: number;
  totalReps: number;
  totalSets: number;
}

export interface SessionTimeSummary {
  timeCompletedSets: number;
  totalTimeUnderTensionSec: number;
  maxHoldWeightKg: number | null;
  hasTimeSets: boolean;
}

export interface SectionSummary {
  warmupCompletedSets: number;
  cooldownCompletedSets: number;
  warmupDurationSec: number;
  cooldownDurationSec: number;
  hasWarmup: boolean;
  hasCooldown: boolean;
}

export interface RecentPR {
  exerciseId: string;
  exerciseName: string;
  maxWeightKg: number;
  reps: number;
  date: string;
}

export interface ExerciseProgressPoint {
  date: string;
  maxWeightKg: number;
  volumeKg: number;
  bestReps: number;
}

export interface TimeProgressionPoint {
  date: string;
  totalDurationSec: number;
  maxDurationSec: number;
  maxWeightKg: number;
  completedSets: number;
}

export interface WeeklyFrequencyPoint {
  label: string;
  weekStart: string;
  count: number;
}

export interface NextRoutineSuggestion {
  routine: Routine;
  lastCompletedSession: WorkoutSession | null;
  reason: 'first' | 'rotation' | 'fallback';
}

export function getExerciseSection(ex: { section?: WorkoutSection }): WorkoutSection {
  return ex.section ?? 'main';
}

export function isMainSection(ex: { section?: WorkoutSection }): boolean {
  return getExerciseSection(ex) === 'main';
}

export function getTrackingMode(ex: { trackingMode?: TrackingMode }): TrackingMode {
  return ex.trackingMode ?? 'reps';
}

export function formatSetSummary(set: WorkoutSet, mode: TrackingMode = 'reps'): string {
  if (mode === 'time') {
    const duration = formatDuration(set.durationSec ?? 0);
    return set.weightKg != null && set.weightKg > 0
      ? `${set.weightKg}kg · ${duration}`
      : duration;
  }

  if (mode === 'cardio') {
    const parts: string[] = [formatDuration(set.durationSec ?? 0)];
    if (set.speedKmh != null && set.speedKmh > 0) {
      parts.push(`${set.speedKmh} km/h`);
    }
    if (set.inclinePct != null && set.inclinePct > 0) {
      parts.push(`${set.inclinePct}%`);
    }
    return parts.join(' · ');
  }

  const w = set.weightKg != null ? `${set.weightKg}kg` : 'PC';
  const r = set.reps != null ? `${set.reps}` : '-';
  return `${w}×${r}`;
}

export function formatTempoBreakdown(tempo?: string): string | null {
  const clean = tempo?.trim();
  if (!clean) return null;
  const match = /^(\d+)-(\d+)-(\d+)$/.exec(clean);
  if (match) {
    const [, c, p, e] = match;
    return `${c}s subir · ${p}s pausa · ${e}s descer`;
  }
  return clean;
}

export function formatTimeUnderTension(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins > 0 && secs > 0) return `${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m`;
  return `${secs}s`;
}

export function computeMainTimeSummary(exercises: WorkoutExerciseLog[]): SessionTimeSummary {
  let timeCompletedSets = 0;
  let totalTimeUnderTensionSec = 0;
  let maxHoldWeightKg: number | null = null;

  for (const ex of exercises) {
    if (!isMainSection(ex) || getTrackingMode(ex) !== 'time') continue;

    for (const set of ex.sets) {
      if (!set.completed) continue;
      timeCompletedSets += 1;
      const duration = set.durationSec && set.durationSec > 0 ? set.durationSec : 0;
      totalTimeUnderTensionSec += duration;
      if (set.weightKg != null && set.weightKg > 0) {
        maxHoldWeightKg =
          maxHoldWeightKg === null ? set.weightKg : Math.max(maxHoldWeightKg, set.weightKg);
      }
    }
  }

  return {
    timeCompletedSets,
    totalTimeUnderTensionSec,
    maxHoldWeightKg,
    hasTimeSets: timeCompletedSets > 0,
  };
}

export function computeSectionSummary(exercises: WorkoutExerciseLog[]): SectionSummary {
  let warmupCompletedSets = 0;
  let cooldownCompletedSets = 0;
  let warmupDurationSec = 0;
  let cooldownDurationSec = 0;

  for (const ex of exercises) {
    const section = getExerciseSection(ex);
    if (section === 'main') continue;

    for (const set of ex.sets) {
      if (!set.completed) continue;
      const duration = set.durationSec && set.durationSec > 0 ? set.durationSec : 0;
      if (section === 'warmup') {
        warmupCompletedSets += 1;
        warmupDurationSec += duration;
      } else {
        cooldownCompletedSets += 1;
        cooldownDurationSec += duration;
      }
    }
  }

  return {
    warmupCompletedSets,
    cooldownCompletedSets,
    warmupDurationSec,
    cooldownDurationSec,
    hasWarmup: warmupCompletedSets > 0,
    hasCooldown: cooldownCompletedSets > 0,
  };
}

export function computeSessionTotals(exercises: WorkoutExerciseLog[]): SessionTotals {
  let totalVolumeKg = 0;
  let totalReps = 0;
  let totalSets = 0;

  for (const ex of exercises) {
    if (!isMainSection(ex)) continue;
    const mode = getTrackingMode(ex);

    for (const set of ex.sets) {
      if (!set.completed) continue;
      totalSets += 1;
      if (mode === 'reps') {
        const reps = set.reps && set.reps > 0 ? set.reps : 0;
        const weight = set.weightKg && set.weightKg > 0 ? set.weightKg : 0;
        totalReps += reps;
        totalVolumeKg += weight * reps;
      }
    }
  }

  return {
    totalVolumeKg: Math.round(totalVolumeKg * 10) / 10,
    totalReps,
    totalSets,
  };
}

export function computeRecentPRs(sessions: WorkoutSession[], limit = 4): RecentPR[] {
  const completed = sessions
    .filter((s) => s.status === 'completed')
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt.localeCompare(b.startedAt));

  const bestByExercise = new Map<string, RecentPR>();

  for (const session of completed) {
    for (const ex of session.exercises) {
      if (!isMainSection(ex) || getTrackingMode(ex) !== 'reps') continue;

      for (const set of ex.sets) {
        if (!set.completed || !set.weightKg || set.weightKg <= 0) continue;
        const reps = set.reps ?? 0;
        const current = bestByExercise.get(ex.exerciseId);
        if (
          !current ||
          set.weightKg > current.maxWeightKg ||
          (set.weightKg === current.maxWeightKg && reps > current.reps)
        ) {
          bestByExercise.set(ex.exerciseId, {
            exerciseId: ex.exerciseId,
            exerciseName: ex.exerciseName,
            maxWeightKg: set.weightKg,
            reps,
            date: session.date,
          });
        }
      }
    }
  }

  return Array.from(bestByExercise.values())
    .sort((a, b) => b.date.localeCompare(a.date) || b.maxWeightKg - a.maxWeightKg)
    .slice(0, limit);
}

export function getExerciseProgressSeries(
  sessions: WorkoutSession[],
  exerciseId: string
): ExerciseProgressPoint[] {
  const completed = sessions
    .filter((s) => s.status === 'completed')
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt.localeCompare(b.startedAt));

  const byDate = new Map<string, ExerciseProgressPoint>();

  for (const session of completed) {
    for (const ex of session.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      if (!isMainSection(ex) || getTrackingMode(ex) !== 'reps') continue;

      let sessionMax = 0;
      let sessionVol = 0;
      let sessionBestReps = 0;
      let hasCompleted = false;

      for (const set of ex.sets) {
        if (!set.completed) continue;
        hasCompleted = true;
        const w = set.weightKg && set.weightKg > 0 ? set.weightKg : 0;
        const r = set.reps && set.reps > 0 ? set.reps : 0;
        sessionVol += w * r;
        if (w > sessionMax) {
          sessionMax = w;
          sessionBestReps = r;
        } else if (w === sessionMax && r > sessionBestReps) {
          sessionBestReps = r;
        }
      }

      if (!hasCompleted) continue;

      const prev = byDate.get(session.date);
      if (!prev) {
        byDate.set(session.date, {
          date: session.date,
          maxWeightKg: sessionMax,
          volumeKg: Math.round(sessionVol * 10) / 10,
          bestReps: sessionBestReps,
        });
      } else {
        byDate.set(session.date, {
          date: session.date,
          maxWeightKg: Math.max(prev.maxWeightKg, sessionMax),
          volumeKg: Math.round((prev.volumeKg + sessionVol) * 10) / 10,
          bestReps: sessionMax >= prev.maxWeightKg ? sessionBestReps : prev.bestReps,
        });
      }
    }
  }

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function getTimeExerciseProgressSeries(
  sessions: WorkoutSession[],
  exerciseId: string
): TimeProgressionPoint[] {
  const completed = sessions
    .filter((s) => s.status === 'completed')
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt.localeCompare(b.startedAt));

  const byDate = new Map<string, TimeProgressionPoint>();

  for (const session of completed) {
    for (const ex of session.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      if (!isMainSection(ex) || getTrackingMode(ex) !== 'time') continue;

      let sessionTotalDuration = 0;
      let sessionMaxDuration = 0;
      let sessionMaxWeight = 0;
      let sessionCompletedSets = 0;

      for (const set of ex.sets) {
        if (!set.completed) continue;
        sessionCompletedSets += 1;
        const dur = set.durationSec && set.durationSec > 0 ? set.durationSec : 0;
        const w = set.weightKg && set.weightKg > 0 ? set.weightKg : 0;
        sessionTotalDuration += dur;
        if (dur > sessionMaxDuration) {
          sessionMaxDuration = dur;
        }
        if (w > sessionMaxWeight) {
          sessionMaxWeight = w;
        }
      }

      if (sessionCompletedSets === 0) continue;

      const prev = byDate.get(session.date);
      if (!prev) {
        byDate.set(session.date, {
          date: session.date,
          totalDurationSec: sessionTotalDuration,
          maxDurationSec: sessionMaxDuration,
          maxWeightKg: sessionMaxWeight,
          completedSets: sessionCompletedSets,
        });
      } else {
        byDate.set(session.date, {
          date: session.date,
          totalDurationSec: prev.totalDurationSec + sessionTotalDuration,
          maxDurationSec: Math.max(prev.maxDurationSec, sessionMaxDuration),
          maxWeightKg: Math.max(prev.maxWeightKg, sessionMaxWeight),
          completedSets: prev.completedSets + sessionCompletedSets,
        });
      }
    }
  }

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function getPreviousExercisePerformance(
  sessions: WorkoutSession[],
  exerciseId: string,
  section?: WorkoutSection
): { date: string; summary: string } | null {
  const completed = sessions
    .filter((s) => s.status === 'completed')
    .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt.localeCompare(a.startedAt));

  for (const session of completed) {
    const match = session.exercises.find(
      (e) =>
        e.exerciseId === exerciseId &&
        (section === undefined || getExerciseSection(e) === section) &&
        e.sets.some((s) => s.completed)
    );
    if (!match) continue;
    const doneSets = match.sets.filter((s) => s.completed);
    if (doneSets.length === 0) continue;

    const mode = getTrackingMode(match);
    const parts = doneSets.slice(0, 4).map((s) => formatSetSummary(s, mode));
    const extra = doneSets.length > 4 ? ` (+${doneSets.length - 4})` : '';
    return {
      date: session.date,
      summary: parts.join(' · ') + extra,
    };
  }

  return null;
}

export function getWeeklyWorkoutFrequency(
  sessions: WorkoutSession[],
  weeks = 6,
  referenceDateStr: string = getLocalDateString()
): WeeklyFrequencyPoint[] {
  const refDate = parseLocalDate(referenceDateStr);
  const dayOfWeek = refDate.getDay(); // 0=Dom .. 6=Sáb
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const currentMondayStr = shiftDateString(referenceDateStr, diffToMonday);

  const completedDates = sessions.filter((s) => s.status === 'completed').map((s) => s.date);
  const result: WeeklyFrequencyPoint[] = [];

  for (let i = weeks - 1; i >= 0; i--) {
    const weekStart = shiftDateString(currentMondayStr, -i * 7);
    const weekEnd = shiftDateString(weekStart, 6);
    const count = completedDates.filter((d) => d >= weekStart && d <= weekEnd).length;
    const [, m, d] = weekStart.split('-');
    result.push({
      label: `${d}/${m}`,
      weekStart,
      count,
    });
  }

  return result;
}

export function getSuggestedNextRoutine(
  programId: string | undefined,
  programRoutines: Routine[],
  sessions: WorkoutSession[]
): NextRoutineSuggestion | null {
  if (programRoutines.length === 0) return null;

  const sorted = [...programRoutines].sort(
    (a, b) => a.order - b.order || a.id.localeCompare(b.id)
  );
  const routineIdSet = new Set(sorted.map((r) => r.id));

  const completedDescending = sessions
    .filter((s) => s.status === 'completed')
    .sort((a, b) => {
      const timeA = a.finishedAt || a.startedAt || a.date;
      const timeB = b.finishedAt || b.startedAt || b.date;
      return timeB.localeCompare(timeA) || b.date.localeCompare(a.date);
    });

  const lastCompletedSession =
    completedDescending.find(
      (s) =>
        (programId !== undefined && s.programId === programId) ||
        (!s.programId &&
          typeof s.routineId === 'string' &&
          s.routineId.length > 0 &&
          routineIdSet.has(s.routineId))
    ) ?? null;

  if (!lastCompletedSession) {
    return {
      routine: sorted[0],
      lastCompletedSession: null,
      reason: 'first',
    };
  }

  const idx = lastCompletedSession.routineId
    ? sorted.findIndex((r) => r.id === lastCompletedSession.routineId)
    : -1;

  if (idx !== -1) {
    return {
      routine: sorted[(idx + 1) % sorted.length],
      lastCompletedSession,
      reason: 'rotation',
    };
  }

  return {
    routine: sorted[0],
    lastCompletedSession,
    reason: 'fallback',
  };
}
