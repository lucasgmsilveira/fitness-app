import type {
  TrackingMode,
  WorkoutExerciseLog,
  WorkoutSection,
  WorkoutSession,
  WorkoutSet,
} from '../db/types';
import { formatDuration, getLocalDateString, parseLocalDate, shiftDateString } from './date';

export interface SessionTotals {
  totalVolumeKg: number;
  totalReps: number;
  totalSets: number;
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

export interface WeeklyFrequencyPoint {
  label: string;
  weekStart: string;
  count: number;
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

    for (const set of ex.sets) {
      if (!set.completed) continue;
      totalSets += 1;
      const reps = set.reps && set.reps > 0 ? set.reps : 0;
      const weight = set.weightKg && set.weightKg > 0 ? set.weightKg : 0;
      totalReps += reps;
      totalVolumeKg += weight * reps;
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
      if (!isMainSection(ex) || getTrackingMode(ex) === 'cardio') continue;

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
      if (!isMainSection(ex) || getTrackingMode(ex) === 'cardio') continue;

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
