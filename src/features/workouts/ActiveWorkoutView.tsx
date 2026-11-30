import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Layers,
  Minimize2,
  Play,
  Plus,
  Timer,
  Trash2,
} from 'lucide-react';
import { db } from '../../db/database';
import {
  DEFAULT_PROGRAM_DESCRIPTION,
  DEFAULT_PROGRAM_ID,
  DEFAULT_PROGRAM_NAME,
  TENDON_PROTOCOL_SHORT_LABELS,
  WORKOUT_SECTIONS,
  WORKOUT_SECTION_LABELS,
  type Exercise,
  type IntensityLevel,
  type Routine,
  type RoutineExercise,
  type WorkoutExerciseLog,
  type WorkoutSection,
  type WorkoutSession,
  type WorkoutSet,
} from '../../db/types';
import { formatClockDuration, formatDateBr } from '../../utils/date';
import {
  computeSessionTotals,
  formatTempoBreakdown,
  getExerciseSection,
  getPreviousExercisePerformance,
  getTrackingMode,
  TENDON_PROTOCOL_BADGE_TONES,
} from '../../utils/workoutStats';
import { Badge } from '../../components/ui/Badge';
import { RestTimerBar } from './RestTimerBar';
import { SetCountdownBar } from './SetCountdownBar';
import { ExercisePickerModal } from './ExercisePickerModal';
import { WorkoutOverviewModal } from './WorkoutOverviewModal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import {
  ExerciseVisualGuideModal,
  type GuideModalTab,
} from '../../components/exercises/ExerciseVisualGuideModal';

interface ActiveWorkoutViewProps {
  session: WorkoutSession;
  exercises: Exercise[];
  completedSessions: WorkoutSession[];
  onMinimize: () => void;
  onFinished: () => void;
}

interface ActiveSetTimerState {
  exLogId: string;
  setId: string;
  exerciseName: string;
  setNumber: number;
  totalSec: number;
  remainingSec: number;
  running: boolean;
  restSec: number;
  finished?: boolean;
}

const SECTION_RANK: Record<WorkoutSection, number> = {
  warmup: 0,
  main: 1,
  cooldown: 2,
};

const INTENSITY_STYLES: Record<
  IntensityLevel,
  { label: string; classes: string }
> = {
  L: {
    label: 'L',
    classes: 'border-sky-400/70 bg-sky-500/15 text-sky-300',
  },
  M: {
    label: 'M',
    classes: 'border-[#84CC16]/70 bg-[#84CC16]/15 text-[#84CC16]',
  },
  P: {
    label: 'P',
    classes: 'border-[#F97316]/80 bg-[#F97316]/20 text-[#F97316]',
  },
};

function nextIntensity(current: IntensityLevel | null): IntensityLevel | null {
  if (current === null) return 'L';
  if (current === 'L') return 'M';
  if (current === 'M') return 'P';
  return null;
}

export function ActiveWorkoutView({
  session,
  exercises,
  completedSessions,
  onMinimize,
  onFinished,
}: ActiveWorkoutViewProps) {
  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(0, Math.floor((Date.now() - Date.parse(session.startedAt)) / 1000))
  );
  const [expandedId, setExpandedId] = useState<string | null>(
    session.exercises[0]?.id ?? null
  );
  const [pickerMode, setPickerMode] = useState<'normal' | 'superset' | null>(null);
  const [pickerTargetSection, setPickerTargetSection] = useState<WorkoutSection>('main');
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [guideTarget, setGuideTarget] = useState<{
    exercise: Exercise;
    tab: GuideModalTab;
  } | null>(null);

  // Rest timer state
  const [restOpen, setRestOpen] = useState(false);
  const [restTotalSec, setRestTotalSec] = useState(90);
  const [restRemainingSec, setRestRemainingSec] = useState(90);
  const [restRunning, setRestRunning] = useState(false);

  // Set countdown timer state
  const [activeSetTimer, setActiveSetTimer] = useState<ActiveSetTimerState | null>(null);

  const sessionRef = useRef(session);
  sessionRef.current = session;

  const exerciseMap = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  // Cronômetro principal baseado no timestamp real de início
  useEffect(() => {
    const update = () => {
      const diff = Math.max(0, Math.floor((Date.now() - Date.parse(session.startedAt)) / 1000));
      setElapsedSec(diff);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [session.startedAt]);

  // Cronômetro de descanso
  useEffect(() => {
    if (!restRunning) return;
    const timer = window.setInterval(() => {
      setRestRemainingSec((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            navigator.vibrate?.([180, 90, 180]);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [restRunning]);

  // Cronômetro regressivo de série (tempo / cardio)
  useEffect(() => {
    if (!activeSetTimer?.running) return;
    const timer = window.setInterval(() => {
      setActiveSetTimer((prev) => {
        if (!prev || !prev.running) return prev;
        if (prev.remainingSec <= 1) {
          return { ...prev, remainingSec: 0, running: false, finished: true };
        }
        return { ...prev, remainingSec: prev.remainingSec - 1 };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeSetTimer?.running]);

  // Conclusão automática quando cronômetro regressivo de série chega a 0
  useEffect(() => {
    if (!activeSetTimer?.finished) return;
    const snapshot = activeSetTimer;

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.([180, 90, 180]);
    }

    const next = sessionRef.current.exercises.map((ex) => {
      if (ex.id !== snapshot.exLogId) return ex;
      return {
        ...ex,
        sets: ex.sets.map((s) =>
          s.id === snapshot.setId
            ? {
                ...s,
                completed: true,
                durationSec: s.durationSec && s.durationSec > 0 ? s.durationSec : snapshot.totalSec,
              }
            : s
        ),
      };
    });

    void saveExercises(next);
    setActiveSetTimer(null);
    if (snapshot.restSec > 0) {
      startRestTimer(snapshot.restSec);
    }
  }, [activeSetTimer?.finished]);

  function startRestTimer(seconds: number) {
    const clean = Math.max(15, seconds);
    setRestTotalSec(clean);
    setRestRemainingSec(clean);
    setRestRunning(true);
    setRestOpen(true);
  }

  function startSetTimer(
    exLog: WorkoutExerciseLog,
    set: WorkoutSet,
    setNumber: number,
    restSec: number
  ) {
    const mode = getTrackingMode(exLog);
    const defaultDuration = mode === 'cardio' ? 300 : 30;
    const totalSec = Math.max(1, set.durationSec ?? exLog.targetDurationSec ?? defaultDuration);
    setActiveSetTimer({
      exLogId: exLog.id,
      setId: set.id,
      exerciseName: exLog.exerciseName,
      setNumber,
      totalSec,
      remainingSec: totalSec,
      running: true,
      restSec,
      finished: false,
    });
  }

  function handleCompleteSetTimerNow() {
    if (!activeSetTimer) return;
    const elapsedInSet =
      activeSetTimer.remainingSec <= 0
        ? activeSetTimer.totalSec
        : Math.max(1, activeSetTimer.totalSec - activeSetTimer.remainingSec);
    const restToStart = activeSetTimer.restSec;
    updateSet(
      activeSetTimer.exLogId,
      activeSetTimer.setId,
      { completed: true, durationSec: elapsedInSet },
      restToStart > 0 ? restToStart : undefined
    );
    setActiveSetTimer(null);
  }

  async function saveExercises(nextExercises: WorkoutExerciseLog[]) {
    const totals = computeSessionTotals(nextExercises);
    await db.workoutSessions.update(sessionRef.current.id, {
      exercises: nextExercises,
      totalVolumeKg: totals.totalVolumeKg,
      totalReps: totals.totalReps,
      totalSets: totals.totalSets,
    });
  }

  function updateSet(
    exLogId: string,
    setId: string,
    patch: Partial<WorkoutSet>,
    autoStartRestSec?: number
  ) {
    const next = session.exercises.map((ex) => {
      if (ex.id !== exLogId) return ex;
      return {
        ...ex,
        sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
      };
    });
    void saveExercises(next);
    if (autoStartRestSec) {
      startRestTimer(autoStartRestSec);
    }
  }

  function addSet(exLogId: string) {
    const next = session.exercises.map((ex) => {
      if (ex.id !== exLogId) return ex;
      const last = ex.sets[ex.sets.length - 1];
      const mode = getTrackingMode(ex);
      const fallbackDuration =
        mode === 'time'
          ? (ex.targetDurationSec ?? 30)
          : mode === 'cardio'
            ? (ex.targetDurationSec ?? 300)
            : null;

      const newSet: WorkoutSet = {
        id: `set-${crypto.randomUUID()}`,
        weightKg: last?.weightKg ?? null,
        reps: last?.reps ?? null,
        durationSec: last?.durationSec ?? fallbackDuration,
        speedKmh: last?.speedKmh ?? null,
        inclinePct: last?.inclinePct ?? null,
        intensity: last?.intensity ?? null,
        rir: last?.rir ?? null,
        completed: false,
      };
      return { ...ex, sets: [...ex.sets, newSet] };
    });
    void saveExercises(next);
  }

  function removeSet(exLogId: string, setId: string) {
    if (activeSetTimer?.setId === setId) {
      setActiveSetTimer(null);
    }
    const next = session.exercises.map((ex) => {
      if (ex.id !== exLogId) return ex;
      if (ex.sets.length <= 1) return ex;
      return { ...ex, sets: ex.sets.filter((s) => s.id !== setId) };
    });
    void saveExercises(next);
  }

  function updateExerciseNotes(exLogId: string, notes: string) {
    const next = session.exercises.map((ex) =>
      ex.id === exLogId ? { ...ex, notes } : ex
    );
    void saveExercises(next);
  }

  function removeExercise(exLogId: string) {
    if (activeSetTimer?.exLogId === exLogId) {
      setActiveSetTimer(null);
    }
    const next = session.exercises.filter((ex) => ex.id !== exLogId);
    void saveExercises(next);
    if (expandedId === exLogId) {
      setExpandedId(next[0]?.id ?? null);
    }
  }

  function handleAddPickedExercise(ex: Exercise) {
    const supersetCode =
      pickerMode === 'superset'
        ? `SS-${session.exercises.filter((e) => e.supersetGroup).length + 1}`
        : undefined;
    const mode = ex.trackingMode ?? 'reps';
    const targetDurationSec =
      mode === 'time'
        ? (ex.defaultDurationSec ?? (ex.tendonProtocol === 'isometric' ? 45 : 30))
        : mode === 'cardio'
          ? (ex.defaultDurationSec ?? 300)
          : undefined;
    const restSec = ex.defaultRestSec ?? (pickerTargetSection === 'main' ? 90 : 30);

    const newLog: WorkoutExerciseLog = {
      id: `wex-${crypto.randomUUID()}`,
      exerciseId: ex.id,
      exerciseName: ex.name,
      equipment: ex.equipment,
      section: pickerTargetSection,
      trackingMode: mode,
      tendonProtocol: ex.tendonProtocol,
      tempo: ex.defaultTempo,
      targetDurationSec,
      restSec,
      supersetGroup: supersetCode,
      sets: [
        {
          id: `set-${crypto.randomUUID()}`,
          weightKg: null,
          reps: null,
          durationSec: targetDurationSec ?? null,
          speedKmh: mode === 'cardio' ? 5 : null,
          inclinePct: mode === 'cardio' ? 1 : null,
          intensity: null,
          rir: null,
          completed: false,
        },
      ],
    };

    const next = [...session.exercises, newLog].sort(
      (a, b) => SECTION_RANK[getExerciseSection(a)] - SECTION_RANK[getExerciseSection(b)]
    );
    void saveExercises(next);
    setExpandedId(newLog.id);
    setPickerMode(null);
  }

  async function handleFinish(lumbarScore: number | null, notes: string) {
    const totals = computeSessionTotals(session.exercises);
    await db.workoutSessions.update(session.id, {
      status: 'completed',
      finishedAt: new Date().toISOString(),
      durationSec: elapsedSec,
      totalVolumeKg: totals.totalVolumeKg,
      totalReps: totals.totalReps,
      totalSets: totals.totalSets,
      lumbarScore,
      notes: notes || undefined,
    });

    if (lumbarScore !== null) {
      const existing = await db.dailyCheckins.get(session.date);
      await db.dailyCheckins.put({
        ...existing,
        date: session.date,
        lumbarScore,
        updatedAt: new Date().toISOString(),
      });
    }

    setOverviewOpen(false);
    onFinished();
  }

  async function handleSaveAsRoutine() {
    const routineExercises: RoutineExercise[] = session.exercises.map((ex) => {
      const meta = exerciseMap.get(ex.exerciseId);
      const section = getExerciseSection(ex);
      const mode = getTrackingMode(ex);
      const restSec = ex.restSec ?? meta?.defaultRestSec ?? 90;
      const tempo = ex.tempo ?? meta?.defaultTempo;

      if (mode === 'time') {
        const dur =
          ex.targetDurationSec ?? meta?.defaultDurationSec ?? ex.sets[0]?.durationSec ?? 30;
        return {
          exerciseId: ex.exerciseId,
          section,
          trackingMode: 'time',
          targetSets: Math.max(1, ex.sets.length),
          targetReps: `${dur}s`,
          tempo,
          targetDurationSec: dur,
          restSec,
          supersetGroup: ex.supersetGroup,
          notes: ex.notes,
        };
      }

      if (mode === 'cardio') {
        const dur =
          ex.targetDurationSec ?? meta?.defaultDurationSec ?? ex.sets[0]?.durationSec ?? 300;
        return {
          exerciseId: ex.exerciseId,
          section,
          trackingMode: 'cardio',
          targetSets: Math.max(1, ex.sets.length),
          targetReps: `${Math.max(1, Math.round(dur / 60))} min`,
          targetDurationSec: dur,
          targetSpeedKmh: ex.sets[0]?.speedKmh ?? undefined,
          targetInclinePct: ex.sets[0]?.inclinePct ?? undefined,
          restSec,
          supersetGroup: ex.supersetGroup,
          notes: ex.notes,
        };
      }

      return {
        exerciseId: ex.exerciseId,
        section,
        trackingMode: 'reps',
        targetSets: Math.max(1, ex.sets.length),
        targetReps: '8-12',
        tempo,
        restSec,
        supersetGroup: ex.supersetGroup,
        notes: ex.notes,
      };
    });

    await db.transaction('rw', [db.programs, db.routines], async () => {
      const now = new Date().toISOString();
      const allPrograms = await db.programs.toArray();
      let targetProgramId =
        (session.programId && allPrograms.some((p) => p.id === session.programId)
          ? session.programId
          : undefined) ??
        allPrograms.find((p) => p.isActive && !p.isArchived)?.id ??
        allPrograms.find((p) => !p.isArchived)?.id ??
        allPrograms[0]?.id;

      if (!targetProgramId) {
        targetProgramId = DEFAULT_PROGRAM_ID;
        await db.programs.put({
          id: DEFAULT_PROGRAM_ID,
          name: DEFAULT_PROGRAM_NAME,
          description: DEFAULT_PROGRAM_DESCRIPTION,
          isActive: true,
          isArchived: false,
          createdAt: now,
          updatedAt: now,
        });
      }

      const programRoutines = await db.routines
        .where('programId')
        .equals(targetProgramId)
        .toArray();
      const nextOrder = programRoutines.reduce((max, r) => Math.max(max, r.order), -1) + 1;

      const routine: Routine = {
        id: `rt-${crypto.randomUUID()}`,
        programId: targetProgramId,
        name: `${session.routineName} (Cópia)`,
        description: 'Salva a partir de um treino realizado',
        order: nextOrder,
        updatedAt: now,
        exercises: routineExercises,
      };
      await db.routines.put(routine);
    });
  }

  async function handleDiscard() {
    await db.workoutSessions.delete(session.id);
    setDiscardConfirmOpen(false);
    setOverviewOpen(false);
    onFinished();
  }

  const sectionGroups = useMemo(() => {
    return WORKOUT_SECTIONS.map((section) => ({
      section,
      items: session.exercises.filter((ex) => getExerciseSection(ex) === section),
    })).filter((grp) => grp.items.length > 0);
  }, [session.exercises]);

  const showSectionHeaders =
    sectionGroups.length > 1 ||
    sectionGroups.some((grp) => grp.section !== 'main');

  return (
    <div className="min-h-dvh bg-[#0B0B0D] text-[#F4F4F6] flex flex-col">
      {/* Barra superior estilo imagem 1 */}
      <header className="sticky top-0 z-30 bg-[#0B0B0D]/95 backdrop-blur-md border-b border-[#1E1E24] safe-top">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onMinimize}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#16161A] border border-[#25252C] text-xs font-medium text-[#D1D5DB] hover:text-white"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            Minimizar
          </button>

          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#16161A] border border-[#25252C]">
            <Clock className="w-3.5 h-3.5 text-[#F97316]" />
            <span className="text-sm font-bold tabular-nums tracking-wide">
              {formatClockDuration(elapsedSec)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setOverviewOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-[#84CC16] text-black text-xs font-bold hover:bg-lime-400"
          >
            Finalizar
          </button>
        </div>
        <div className="max-w-3xl mx-auto px-4 pb-2">
          <p className="text-xs text-[#9CA3AF] truncate">{session.routineName}</p>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-4 space-y-3 pb-32">
        {activeSetTimer && (
          <SetCountdownBar
            exerciseName={activeSetTimer.exerciseName}
            setNumber={activeSetTimer.setNumber}
            remainingSec={activeSetTimer.remainingSec}
            totalSec={activeSetTimer.totalSec}
            running={activeSetTimer.running}
            onToggleRun={() =>
              setActiveSetTimer((prev) =>
                prev ? { ...prev, running: !prev.running } : null
              )
            }
            onAdjust={(delta) =>
              setActiveSetTimer((prev) => {
                if (!prev) return null;
                const nextRemaining = Math.max(1, prev.remainingSec + delta);
                const nextTotal = Math.max(prev.totalSec, nextRemaining);
                return {
                  ...prev,
                  remainingSec: nextRemaining,
                  totalSec: nextTotal,
                };
              })
            }
            onReset={() =>
              setActiveSetTimer((prev) =>
                prev
                  ? { ...prev, remainingSec: prev.totalSec, running: false, finished: false }
                  : null
              )
            }
            onCompleteNow={handleCompleteSetTimerNow}
            onDismiss={() => setActiveSetTimer(null)}
          />
        )}

        {restOpen && (
          <RestTimerBar
            remainingSec={restRemainingSec}
            totalSec={restTotalSec}
            running={restRunning}
            onToggleRun={() => setRestRunning((r) => !r)}
            onAdjust={(delta) =>
              setRestRemainingSec((prev) => Math.max(0, prev + delta))
            }
            onResetPreset={(sec) => startRestTimer(sec)}
            onDismiss={() => {
              setRestRunning(false);
              setRestOpen(false);
            }}
          />
        )}

        {sectionGroups.map(({ section, items }) => (
          <div key={section} className="space-y-3">
            {showSectionHeaders && (
              <div className="flex items-center gap-2 pt-1">
                {section === 'warmup' && (
                  <>
                    <Badge tone="blue">{WORKOUT_SECTION_LABELS.warmup}</Badge>
                    <span className="text-xs text-[#9CA3AF]">
                      Não entra em volume/PRs
                    </span>
                  </>
                )}
                {section === 'main' && (
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
                    {WORKOUT_SECTION_LABELS.main}
                  </span>
                )}
                {section === 'cooldown' && (
                  <>
                    <Badge tone="lime">{WORKOUT_SECTION_LABELS.cooldown}</Badge>
                    <span className="text-xs text-[#9CA3AF]">
                      Opcional · conforto e mobilidade
                    </span>
                  </>
                )}
              </div>
            )}

            {items.map((exLog) => {
              const isExpanded = expandedId === exLog.id;
              const totalSets = exLog.sets.length;
              const doneCount = exLog.sets.filter((s) => s.completed).length;
              const allDone = totalSets > 0 && doneCount === totalSets;
              const inProgress = doneCount > 0 && !allDone;
              const borderAccent = allDone
                ? 'border-l-[#84CC16]'
                : inProgress || isExpanded
                  ? 'border-l-[#F97316]'
                  : 'border-l-[#3F3F46]';

              const meta = exerciseMap.get(exLog.exerciseId);
              const mode = getTrackingMode(exLog);
              const protocol = exLog.tendonProtocol ?? meta?.tendonProtocol;
              const tempo = exLog.tempo?.trim();
              const tempoBreakdown = formatTempoBreakdown(tempo);
              const restSec = exLog.restSec ?? meta?.defaultRestSec ?? 60;
              const previous = getPreviousExercisePerformance(
                completedSessions,
                exLog.exerciseId,
                section
              );
              const guideExercise: Exercise = meta ?? {
                id: exLog.exerciseId,
                name: exLog.exerciseName,
                muscleGroup: 'Outro',
                equipment: exLog.equipment,
                defaultRestSec: 90,
                tendonProtocol: protocol,
                defaultTempo: tempo,
                notes: exLog.notes,
                createdAt: session.startedAt,
              };

              return (
                <div
                  key={exLog.id}
                  className={`rounded-2xl bg-[#16161A] border border-[#25252C] border-l-4 ${borderAccent} overflow-hidden`}
                >
                  <div className="px-4 py-3.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : exLog.id)}
                      className="flex-1 min-w-0 flex items-center justify-between gap-3 text-left"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-semibold text-[#F4F4F6] truncate">
                            {exLog.exerciseName}
                          </p>
                          {exLog.supersetGroup && (
                            <span className="text-[0.75rem] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              {exLog.supersetGroup}
                            </span>
                          )}
                          {protocol && (
                            <Badge
                              tone={TENDON_PROTOCOL_BADGE_TONES[protocol]}
                              className="text-[0.6875rem] px-1.5 py-0"
                            >
                              {TENDON_PROTOCOL_SHORT_LABELS[protocol]}
                            </Badge>
                          )}
                          {tempo && (
                            <Badge tone="neutral" className="text-[0.6875rem] px-1.5 py-0">
                              Cad. {tempo}
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-[#9CA3AF]">{exLog.equipment}</span>
                          <span className="text-[#3F3F46]">|</span>
                          <div className="flex items-center gap-1">
                            {exLog.sets.map((s) => (
                              <span
                                key={s.id}
                                className={`w-2.5 h-2.5 rounded-full border ${
                                  s.completed
                                    ? 'border-[#84CC16] bg-[#84CC16]/30'
                                    : s.weightKg || s.reps || s.durationSec || s.speedKmh
                                      ? 'border-[#F97316]'
                                      : 'border-[#4B5563]'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      {isExpanded ? (
                        <ChevronUp className="w-5 h-5 text-[#9CA3AF] shrink-0" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-[#9CA3AF] shrink-0" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setGuideTarget({ exercise: guideExercise, tab: 'execution' })
                      }
                      aria-label={`Ver guia visual de ${exLog.exerciseName}`}
                      title="Ver execução e músculos trabalhados"
                      className="p-2 rounded-xl bg-[#1E1E24] border border-[#2A2A33] text-[#9CA3AF] hover:text-[#F97316] hover:border-[#F97316]/50 shrink-0 transition-colors"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="px-3.5 pb-4 pt-1 border-t border-[#22222A] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[0.8125rem]">
                        <span className="text-[#9CA3AF] truncate">
                          {previous
                            ? `Anterior (${formatDateBr(previous.date)}): ${previous.summary}`
                            : 'Sem histórico anterior para este exercício'}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setGuideTarget({ exercise: guideExercise, tab: 'execution' })
                            }
                            className="px-2 py-0.5 rounded-lg bg-[#1E1E24] border border-[#2C2C35] text-[0.75rem] font-medium text-[#D1D5DB] hover:text-[#F97316]"
                          >
                            Execução
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setGuideTarget({ exercise: guideExercise, tab: 'muscles' })
                            }
                            className="px-2 py-0.5 rounded-lg bg-[#1E1E24] border border-[#2C2C35] text-[0.75rem] font-medium text-[#D1D5DB] hover:text-[#38BDF8]"
                          >
                            Músculos
                          </button>
                          <button
                            type="button"
                            onClick={() => removeExercise(exLog.id)}
                            className="text-red-400/80 hover:text-red-400 inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remover
                          </button>
                        </div>
                      </div>

                      {(tempo || (mode === 'time' && exLog.targetDurationSec)) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#121216] border border-[#25252C] px-3 py-2 text-xs">
                          {tempo && (
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-[#F97316]">
                                Cadência {tempo}
                              </span>
                              {tempoBreakdown && tempoBreakdown !== tempo && (
                                <span className="text-[#D1D5DB]">{tempoBreakdown}</span>
                              )}
                            </div>
                          )}
                          {mode === 'time' && exLog.targetDurationSec && (
                            <span className="font-medium text-[#38BDF8] tabular-nums">
                              Alvo: {exLog.sets.length} × {exLog.targetDurationSec}s
                            </span>
                          )}
                        </div>
                      )}

                      {/* Cabeçalho da tabela de séries por modo */}
                      {mode === 'reps' && (
                        <div className="grid grid-cols-[2rem_1fr_1fr_4.5rem_2.4rem] gap-1.5 text-[0.8125rem] font-medium text-[#9CA3AF] px-1 text-center">
                          <span>Série</span>
                          <span>Carga (kg)</span>
                          <span>Reps</span>
                          <span>Esforço</span>
                          <span>✓</span>
                        </div>
                      )}

                      {mode === 'time' && (
                        <div className="grid grid-cols-[2rem_0.85fr_1.35fr_4.2rem_2.4rem] gap-1.5 text-[0.8125rem] font-medium text-[#9CA3AF] px-1 text-center">
                          <span>Série</span>
                          <span>Carga (opc.)</span>
                          <span>Tempo (s)</span>
                          <span>Esforço</span>
                          <span>✓</span>
                        </div>
                      )}

                      {mode === 'cardio' && (
                        <div className="grid grid-cols-[1.75rem_1fr_1fr_1fr_2.25rem_2.4rem] gap-1 text-[0.8125rem] font-medium text-[#9CA3AF] px-1 text-center">
                          <span>Série</span>
                          <span>Min</span>
                          <span>km/h</span>
                          <span>Incl. %</span>
                          <span>▶</span>
                          <span>✓</span>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        {exLog.sets.map((set, idx) => {
                          const intensityMeta = set.intensity
                            ? INTENSITY_STYLES[set.intensity]
                            : null;
                          const isTimerActive = activeSetTimer?.setId === set.id;
                          const cardioSeconds =
                            set.durationSec ?? exLog.targetDurationSec ?? 0;
                          const cardioMinValue =
                            set.durationSec != null
                              ? Math.round((set.durationSec / 60) * 10) / 10
                              : '';

                          return (
                            <div key={set.id} className="space-y-1">
                              {mode === 'reps' && (
                                <div className="grid grid-cols-[2rem_1fr_1fr_4.5rem_2.4rem] gap-1.5 items-center">
                                  <button
                                    type="button"
                                    onClick={() => removeSet(exLog.id, set.id)}
                                    title={
                                      exLog.sets.length > 1
                                        ? 'Toque para remover série'
                                        : 'Série 1'
                                    }
                                    className="text-xs font-semibold text-[#9CA3AF] hover:text-red-400 text-center py-2"
                                  >
                                    {idx + 1}
                                  </button>

                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    step="any"
                                    min={0}
                                    placeholder="0"
                                    value={set.weightKg ?? ''}
                                    onChange={(e) =>
                                      updateSet(exLog.id, set.id, {
                                        weightKg:
                                          e.target.value === ''
                                            ? null
                                            : Math.max(0, Number(e.target.value)),
                                      })
                                    }
                                    className="w-full text-center py-2 px-1 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-sm font-medium text-[#F4F4F6] tabular-nums focus:outline-none focus:border-[#F97316]"
                                  />

                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    placeholder="0"
                                    value={set.reps ?? ''}
                                    onChange={(e) =>
                                      updateSet(exLog.id, set.id, {
                                        reps:
                                          e.target.value === ''
                                            ? null
                                            : Math.max(0, Math.round(Number(e.target.value))),
                                      })
                                    }
                                    className="w-full text-center py-2 px-1 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-sm font-medium text-[#F4F4F6] tabular-nums focus:outline-none focus:border-[#F97316]"
                                  />

                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSet(exLog.id, set.id, {
                                        intensity: nextIntensity(set.intensity),
                                      })
                                    }
                                    title="Alternar intensidade: L (Leve) / M (Moderada) / P (Pesada)"
                                    className={`py-2 px-1.5 rounded-xl border text-xs font-bold transition-colors ${
                                      intensityMeta
                                        ? intensityMeta.classes
                                        : 'border-dashed border-[#3B3B46] text-[#6B7280] bg-[#141418]'
                                    }`}
                                  >
                                    {intensityMeta ? intensityMeta.label : '—'}
                                    {set.rir !== null ? ` · ${set.rir}` : ''}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextDone = !set.completed;
                                      updateSet(
                                        exLog.id,
                                        set.id,
                                        { completed: nextDone },
                                        nextDone ? restSec : undefined
                                      );
                                    }}
                                    aria-label="Concluir série"
                                    className={`w-9 h-9 mx-auto rounded-full border-2 flex items-center justify-center transition-colors ${
                                      set.completed
                                        ? 'border-[#84CC16] bg-[#84CC16]/20 text-[#84CC16]'
                                        : 'border-[#3F3F46] text-[#6B7280] hover:border-[#84CC16]/60'
                                    }`}
                                  >
                                    <Check className="w-4 h-4 stroke-[2.5]" />
                                  </button>
                                </div>
                              )}

                              {mode === 'time' && (
                                <div className="grid grid-cols-[2rem_0.85fr_1.35fr_4.2rem_2.4rem] gap-1.5 items-center">
                                  <button
                                    type="button"
                                    onClick={() => removeSet(exLog.id, set.id)}
                                    title={
                                      exLog.sets.length > 1
                                        ? 'Toque para remover série'
                                        : 'Série 1'
                                    }
                                    className="text-xs font-semibold text-[#9CA3AF] hover:text-red-400 text-center py-2"
                                  >
                                    {idx + 1}
                                  </button>

                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    step="any"
                                    min={0}
                                    placeholder="—"
                                    value={set.weightKg ?? ''}
                                    onChange={(e) =>
                                      updateSet(exLog.id, set.id, {
                                        weightKg:
                                          e.target.value === ''
                                            ? null
                                            : Math.max(0, Number(e.target.value)),
                                      })
                                    }
                                    className="w-full text-center py-2 px-1 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-sm font-medium text-[#F4F4F6] tabular-nums focus:outline-none focus:border-[#F97316]"
                                  />

                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      inputMode="numeric"
                                      min={0}
                                      placeholder={String(exLog.targetDurationSec ?? 30)}
                                      value={set.durationSec ?? ''}
                                      onChange={(e) =>
                                        updateSet(exLog.id, set.id, {
                                          durationSec:
                                            e.target.value === ''
                                              ? null
                                              : Math.max(0, Math.round(Number(e.target.value))),
                                        })
                                      }
                                      className="w-full min-w-0 text-center py-2 px-1 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-sm font-medium text-[#F4F4F6] tabular-nums focus:outline-none focus:border-[#38BDF8]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        startSetTimer(exLog, set, idx + 1, restSec)
                                      }
                                      aria-label={`Iniciar cronômetro da série ${idx + 1}`}
                                      title="Iniciar cronômetro regressivo"
                                      className={`p-2 rounded-xl border shrink-0 transition-colors ${
                                        isTimerActive
                                          ? 'bg-[#38BDF8] text-black border-[#38BDF8]'
                                          : 'bg-[#1E1E24] text-[#38BDF8] border-[#2C2C35] hover:border-[#38BDF8]/60'
                                      }`}
                                    >
                                      <Play className="w-3.5 h-3.5 fill-current" />
                                    </button>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSet(exLog.id, set.id, {
                                        intensity: nextIntensity(set.intensity),
                                      })
                                    }
                                    title="Alternar intensidade: L (Leve) / M (Moderada) / P (Pesada)"
                                    className={`py-2 px-1.5 rounded-xl border text-xs font-bold transition-colors ${
                                      intensityMeta
                                        ? intensityMeta.classes
                                        : 'border-dashed border-[#3B3B46] text-[#6B7280] bg-[#141418]'
                                    }`}
                                  >
                                    {intensityMeta ? intensityMeta.label : '—'}
                                    {set.rir !== null ? ` · ${set.rir}` : ''}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextDone = !set.completed;
                                      updateSet(
                                        exLog.id,
                                        set.id,
                                        { completed: nextDone },
                                        nextDone ? restSec : undefined
                                      );
                                    }}
                                    aria-label="Concluir série"
                                    className={`w-9 h-9 mx-auto rounded-full border-2 flex items-center justify-center transition-colors ${
                                      set.completed
                                        ? 'border-[#84CC16] bg-[#84CC16]/20 text-[#84CC16]'
                                        : 'border-[#3F3F46] text-[#6B7280] hover:border-[#84CC16]/60'
                                    }`}
                                  >
                                    <Check className="w-4 h-4 stroke-[2.5]" />
                                  </button>
                                </div>
                              )}

                              {mode === 'cardio' && (
                                <div className="grid grid-cols-[1.75rem_1fr_1fr_1fr_2.25rem_2.4rem] gap-1 items-center">
                                  <button
                                    type="button"
                                    onClick={() => removeSet(exLog.id, set.id)}
                                    title={
                                      exLog.sets.length > 1
                                        ? 'Toque para remover série'
                                        : 'Série 1'
                                    }
                                    className="text-xs font-semibold text-[#9CA3AF] hover:text-red-400 text-center py-2"
                                  >
                                    {idx + 1}
                                  </button>

                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    step="any"
                                    min={0}
                                    placeholder="5"
                                    value={cardioMinValue}
                                    onChange={(e) =>
                                      updateSet(exLog.id, set.id, {
                                        durationSec:
                                          e.target.value === ''
                                            ? null
                                            : Math.max(
                                                0,
                                                Math.round(Number(e.target.value) * 60)
                                              ),
                                      })
                                    }
                                    className="w-full text-center py-2 px-1 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-sm font-medium text-[#F4F4F6] tabular-nums focus:outline-none focus:border-[#38BDF8]"
                                  />

                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    step="any"
                                    min={0}
                                    placeholder="—"
                                    value={set.speedKmh ?? ''}
                                    onChange={(e) =>
                                      updateSet(exLog.id, set.id, {
                                        speedKmh:
                                          e.target.value === ''
                                            ? null
                                            : Math.max(0, Number(e.target.value)),
                                      })
                                    }
                                    className="w-full text-center py-2 px-1 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-sm font-medium text-[#F4F4F6] tabular-nums focus:outline-none focus:border-[#F97316]"
                                  />

                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    step="any"
                                    min={0}
                                    placeholder="—"
                                    value={set.inclinePct ?? ''}
                                    onChange={(e) =>
                                      updateSet(exLog.id, set.id, {
                                        inclinePct:
                                          e.target.value === ''
                                            ? null
                                            : Math.max(0, Number(e.target.value)),
                                      })
                                    }
                                    className="w-full text-center py-2 px-1 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-sm font-medium text-[#F4F4F6] tabular-nums focus:outline-none focus:border-[#F97316]"
                                  />

                                  <button
                                    type="button"
                                    disabled={cardioSeconds <= 0}
                                    onClick={() =>
                                      startSetTimer(exLog, set, idx + 1, restSec)
                                    }
                                    aria-label={`Iniciar cronômetro da série ${idx + 1}`}
                                    title="Iniciar cronômetro regressivo"
                                    className={`w-9 h-9 mx-auto rounded-xl border flex items-center justify-center transition-colors disabled:opacity-30 ${
                                      isTimerActive
                                        ? 'bg-[#38BDF8] text-black border-[#38BDF8]'
                                        : 'bg-[#1E1E24] text-[#38BDF8] border-[#2C2C35] hover:border-[#38BDF8]/60'
                                    }`}
                                  >
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextDone = !set.completed;
                                      updateSet(
                                        exLog.id,
                                        set.id,
                                        { completed: nextDone },
                                        nextDone ? restSec : undefined
                                      );
                                    }}
                                    aria-label="Concluir série"
                                    className={`w-9 h-9 mx-auto rounded-full border-2 flex items-center justify-center transition-colors ${
                                      set.completed
                                        ? 'border-[#84CC16] bg-[#84CC16]/20 text-[#84CC16]'
                                        : 'border-[#3F3F46] text-[#6B7280] hover:border-[#84CC16]/60'
                                    }`}
                                  >
                                    <Check className="w-4 h-4 stroke-[2.5]" />
                                  </button>
                                </div>
                              )}

                              {/* Seletor rápido de RIR quando intensidade estiver marcada */}
                              {mode !== 'cardio' && set.intensity !== null && (
                                <div className="flex items-center justify-end gap-1 pr-1">
                                  <span className="text-[0.75rem] text-[#9CA3AF] mr-1">
                                    RIR:
                                  </span>
                                  {[0, 1, 2, 3, 4].map((rirVal) => (
                                    <button
                                      key={rirVal}
                                      type="button"
                                      onClick={() =>
                                        updateSet(exLog.id, set.id, {
                                          rir: set.rir === rirVal ? null : rirVal,
                                        })
                                      }
                                      className={`px-1.5 py-0.5 rounded text-[0.75rem] font-medium border ${
                                        set.rir === rirVal
                                          ? 'bg-[#F97316]/20 border-[#F97316]/60 text-[#F97316]'
                                          : 'bg-[#141418] border-[#25252C] text-[#9CA3AF]'
                                      }`}
                                    >
                                      {rirVal}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => addSet(exLog.id)}
                        className="w-full py-2 rounded-xl bg-[#1E1E24] hover:bg-[#272730] border border-[#2C2C35] text-xs font-semibold text-[#84CC16] flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        Próxima Série
                      </button>

                      <input
                        type="text"
                        value={exLog.notes ?? ''}
                        onChange={(e) => updateExerciseNotes(exLog.id, e.target.value)}
                        placeholder="Adicionar nota técnica ou ajuste de banco..."
                        className="w-full px-3 py-2 rounded-xl bg-[#1E1E24] border border-[#25252C] text-xs text-[#F4F4F6] placeholder-[#6B7280] focus:outline-none focus:border-[#F97316]"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}

        {/* Botões + Superset / + Exercício como na imagem 1 */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              setPickerTargetSection('main');
              setPickerMode('superset');
            }}
            className="py-3 rounded-2xl bg-[#16161A] border border-[#25252C] hover:border-[#84CC16]/50 text-xs font-semibold text-[#84CC16] flex items-center justify-center gap-1.5"
          >
            <Layers className="w-4 h-4" />
            + Superset
          </button>
          <button
            type="button"
            onClick={() => {
              setPickerTargetSection('main');
              setPickerMode('normal');
            }}
            className="py-3 rounded-2xl bg-[#16161A] border border-[#25252C] hover:border-[#84CC16]/50 text-xs font-semibold text-[#84CC16] flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            + Exercício
          </button>
        </div>
      </main>

      {/* Barra inferior fixa do treino ativo */}
      <footer className="fixed bottom-0 inset-x-0 z-30 bg-[#121216]/95 backdrop-blur-md border-t border-[#25252C] safe-bottom">
        <div className="max-w-3xl mx-auto grid grid-cols-3 h-16 px-4 items-center">
          <button
            type="button"
            onClick={() => {
              if (!restOpen) {
                startRestTimer(restTotalSec);
              } else {
                setRestOpen(false);
              }
            }}
            className="flex flex-col items-center justify-center gap-1 text-[0.8125rem] font-medium text-[#D1D5DB] hover:text-[#F97316]"
          >
            <Timer className="w-5 h-5" />
            <span>Descanso</span>
          </button>

          <button
            type="button"
            onClick={onMinimize}
            className="flex flex-col items-center justify-center gap-1 text-[0.8125rem] font-medium text-[#D1D5DB] hover:text-white"
          >
            <Minimize2 className="w-5 h-5" />
            <span>Minimizar</span>
          </button>

          <button
            type="button"
            onClick={() => setOverviewOpen(true)}
            className="flex flex-col items-center justify-center gap-1 text-[0.8125rem] font-semibold text-[#84CC16]"
          >
            <Check className="w-5 h-5" />
            <span>Finalizar</span>
          </button>
        </div>
      </footer>

      <ExercisePickerModal
        open={pickerMode !== null}
        onClose={() => setPickerMode(null)}
        exercises={exercises}
        onSelect={handleAddPickedExercise}
        defaultGroupFilter={
          pickerTargetSection === 'main' ? 'Todos' : 'Cardio/Mobilidade'
        }
        sectionSelector={{
          value: pickerTargetSection,
          onChange: setPickerTargetSection,
        }}
        title={
          pickerMode === 'superset'
            ? 'Adicionar Exercício em Superset'
            : 'Adicionar Exercício ao Treino'
        }
      />

      <WorkoutOverviewModal
        open={overviewOpen}
        onClose={() => setOverviewOpen(false)}
        session={session}
        elapsedSec={elapsedSec}
        onFinish={handleFinish}
        onSaveAsRoutine={handleSaveAsRoutine}
        onDiscard={async () => setDiscardConfirmOpen(true)}
      />

      <ConfirmDialog
        open={discardConfirmOpen}
        onClose={() => setDiscardConfirmOpen(false)}
        onConfirm={handleDiscard}
        title="Descartar treino atual?"
        description="Todas as séries registradas nesta sessão em andamento serão removidas permanentemente."
        confirmLabel="Descartar"
      />

      <ExerciseVisualGuideModal
        open={guideTarget !== null}
        onClose={() => setGuideTarget(null)}
        exercise={guideTarget?.exercise ?? null}
        initialTab={guideTarget?.tab}
      />
    </div>
  );
}
