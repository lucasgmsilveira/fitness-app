import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Dumbbell,
  Eye,
  FolderKanban,
  Layers,
  Pencil,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { db } from '../../db/database';
import {
  archiveProgram,
  deepCloneRoutineExercises,
  moveRoutineInProgram,
  setActiveProgram,
  unarchiveProgram,
} from '../../db/programs';
import {
  TENDON_PROTOCOL_SHORT_LABELS,
  WORKOUT_SECTIONS,
  WORKOUT_SECTION_LABELS,
  type Exercise,
  type Routine,
  type RoutineExercise,
  type WorkoutExerciseLog,
  type WorkoutProgram,
  type WorkoutSession,
} from '../../db/types';
import { getLocalDateString } from '../../utils/date';
import {
  getExerciseSection,
  getPreviousExercisePerformance,
  getSuggestedNextRoutine,
  getTrackingMode,
  isMainSection,
  TENDON_PROTOCOL_BADGE_TONES,
} from '../../utils/workoutStats';
import { AppShell } from '../../components/layout/AppShell';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { EmptyState } from '../../components/ui/EmptyState';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { ProgramFormModal } from './ProgramFormModal';
import { ProgramManagerModal } from './ProgramManagerModal';
import { RoutineEditorModal } from './RoutineEditorModal';
import { StartWorkoutModal } from './StartWorkoutModal';
import {
  getTendonSuggestionMatches,
  TendonSuggestionModal,
} from './TendonSuggestionModal';
import { WorkoutHistoryList } from './WorkoutHistoryList';
import { ExerciseCatalogView } from './ExerciseCatalogView';
import { ExerciseVisualGuideModal } from '../../components/exercises/ExerciseVisualGuideModal';

type WorkoutSubTab = 'routines' | 'history' | 'exercises';

interface StartSessionOptions {
  includeWarmup: boolean;
  includeCooldown: boolean;
}

interface WorkoutsPageProps {
  programs?: WorkoutProgram[];
  routines: Routine[];
  exercises: Exercise[];
  sessions: WorkoutSession[];
  activeSession: WorkoutSession | undefined;
  onOpenActiveSession: () => void;
}

function formatPrescription(item: RoutineExercise, meta?: Exercise): string {
  const mode = getTrackingMode({ trackingMode: item.trackingMode ?? meta?.trackingMode });
  const tempo = item.tempo?.trim();
  if (mode === 'cardio') {
    const mins = Math.round((item.targetDurationSec ?? 300) / 60);
    const parts = [`${mins} min`];
    if (item.targetSpeedKmh != null && item.targetSpeedKmh > 0) {
      parts.push(`${item.targetSpeedKmh} km/h`);
    }
    if (item.targetInclinePct != null && item.targetInclinePct > 0) {
      parts.push(`${item.targetInclinePct}%`);
    }
    return parts.join(' · ');
  }
  if (mode === 'time') {
    const dur = item.targetDurationSec ?? meta?.defaultDurationSec;
    return `${item.targetSets}×${dur ? `${dur}s` : item.targetReps}`;
  }
  const base = `${item.targetSets}×${item.targetReps}`;
  return tempo ? `${base} · Cad. ${tempo}` : base;
}

export function WorkoutsPage({
  programs: programsProp,
  routines,
  exercises,
  sessions,
  activeSession,
  onOpenActiveSession,
}: WorkoutsPageProps) {
  const [subTab, setSubTab] = useState<WorkoutSubTab>('routines');
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [programFormState, setProgramFormState] = useState<{
    open: boolean;
    mode: 'create' | 'duplicate' | 'edit';
    targetProgram: WorkoutProgram | null;
  }>({ open: false, mode: 'create', targetProgram: null });
  const [programManagerOpen, setProgramManagerOpen] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);
  const [deleteRoutineTarget, setDeleteRoutineTarget] = useState<Routine | null>(null);
  const [guideExercise, setGuideExercise] = useState<Exercise | null>(null);
  const [pendingStartRoutine, setPendingStartRoutine] = useState<Routine | null>(null);
  const [tendonModalOpen, setTendonModalOpen] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(() => new Set());
  function toggleSection(key: string) {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const queriedPrograms = useLiveQuery(
    () => (programsProp === undefined ? db.programs.toArray() : Promise.resolve(programsProp)),
    [programsProp]
  );
  const allPrograms = useMemo(
    () => programsProp ?? queriedPrograms ?? [],
    [programsProp, queriedPrograms]
  );

  const tendonDismissedState = useLiveQuery(async () => {
    const row = await db.appMeta.get('tendonSuggestionDismissed');
    return { loaded: true, dismissed: row?.value === 'true' };
  }, []);

  const programMap = useMemo(
    () => new Map(allPrograms.map((p) => [p.id, p])),
    [allPrograms]
  );

  const orderedProgramsForSelect = useMemo(() => {
    const nonArchived = allPrograms
      .filter((p) => !p.isArchived)
      .sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
      });
    const archived = allPrograms
      .filter((p) => p.isArchived)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
    return { nonArchived, archived };
  }, [allPrograms]);

  const activeProgram = useMemo(
    () => allPrograms.find((p) => p.isActive && !p.isArchived) ?? null,
    [allPrograms]
  );

  const viewingProgram = useMemo(() => {
    if (selectedProgramId) {
      const matched = allPrograms.find((p) => p.id === selectedProgramId);
      if (matched) return matched;
    }
    return activeProgram ?? allPrograms.find((p) => !p.isArchived) ?? allPrograms[0] ?? null;
  }, [selectedProgramId, allPrograms, activeProgram]);

  const sortedRoutines = useMemo(
    () => [...routines].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id)),
    [routines]
  );

  const viewingRoutines = useMemo(() => {
    if (viewingProgram) {
      return routines
        .filter((r) => r.programId === viewingProgram.id)
        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    }
    return allPrograms.length === 0 ? sortedRoutines : [];
  }, [viewingProgram, routines, allPrograms.length, sortedRoutines]);

  const nextRoutineSuggestion = useMemo(() => {
    if (
      !viewingProgram ||
      !viewingProgram.isActive ||
      viewingProgram.isArchived ||
      activeSession ||
      viewingRoutines.length === 0
    ) {
      return null;
    }
    return getSuggestedNextRoutine(viewingProgram.id, viewingRoutines, sessions);
  }, [viewingProgram, activeSession, viewingRoutines, sessions]);

  const tendonMatches = useMemo(
    () => getTendonSuggestionMatches(viewingRoutines),
    [viewingRoutines]
  );
  const hasPendingTendonSuggestions = useMemo(
    () => tendonMatches.some((m) => m.routine !== null && m.addedCount > 0),
    [tendonMatches]
  );
  const showTendonBanner =
    Boolean(tendonDismissedState?.loaded) &&
    !tendonDismissedState?.dismissed &&
    hasPendingTendonSuggestions;

  const exerciseMap = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const completedSessions = useMemo(
    () => sessions.filter((s) => s.status === 'completed'),
    [sessions]
  );

  function openProgramForm(
    mode: 'create' | 'duplicate' | 'edit',
    targetProgram: WorkoutProgram | null = null
  ) {
    setProgramFormState({ open: true, mode, targetProgram });
  }

  function handleRequestStartRoutine(routine: Routine) {
    if (activeSession) {
      onOpenActiveSession();
      return;
    }

    const hasWarmupOrCooldown = routine.exercises.some(
      (item) => getExerciseSection(item) !== 'main'
    );
    if (hasWarmupOrCooldown) {
      setPendingStartRoutine(routine);
      return;
    }

    void startSessionFromRoutine(routine, { includeWarmup: true, includeCooldown: true });
  }

  async function startSessionFromRoutine(
    routine?: Routine,
    options: StartSessionOptions = { includeWarmup: true, includeCooldown: true }
  ) {
    if (activeSession) {
      onOpenActiveSession();
      return;
    }

    const selectedItems = routine
      ? WORKOUT_SECTIONS.flatMap((sec) =>
          routine.exercises.filter((item) => {
            const itemSection = getExerciseSection(item);
            if (itemSection !== sec) return false;
            if (itemSection === 'warmup' && !options.includeWarmup) return false;
            if (itemSection === 'cooldown' && !options.includeCooldown) return false;
            return true;
          })
        )
      : [];

    const exerciseLogs: WorkoutExerciseLog[] = selectedItems.map((item) => {
      const meta = exerciseMap.get(item.exerciseId);
      const section = getExerciseSection(item);
      const trackingMode = item.trackingMode ?? meta?.trackingMode ?? 'reps';
      const targetDurationSec =
        item.targetDurationSec ??
        meta?.defaultDurationSec ??
        (trackingMode === 'time' ? 30 : trackingMode === 'cardio' ? 300 : undefined);
      const restSec = item.restSec ?? meta?.defaultRestSec ?? (section === 'main' ? 90 : 30);
      const tempo = item.tempo?.trim() || meta?.defaultTempo?.trim() || undefined;

      return {
        id: `wex-${crypto.randomUUID()}`,
        exerciseId: item.exerciseId,
        exerciseName: meta?.name ?? 'Exercício',
        equipment: meta?.equipment ?? 'Livre',
        section,
        trackingMode,
        tendonProtocol: meta?.tendonProtocol,
        tempo,
        targetDurationSec,
        restSec,
        supersetGroup: item.supersetGroup,
        notes: item.notes,
        sets: Array.from({ length: Math.max(1, item.targetSets) }, () => ({
          id: `set-${crypto.randomUUID()}`,
          weightKg: null,
          reps: null,
          durationSec:
            trackingMode === 'time'
              ? (targetDurationSec ?? 30)
              : trackingMode === 'cardio'
                ? (targetDurationSec ?? 300)
                : null,
          speedKmh: trackingMode === 'cardio' ? (item.targetSpeedKmh ?? null) : null,
          inclinePct: trackingMode === 'cardio' ? (item.targetInclinePct ?? null) : null,
          intensity: null,
          rir: null,
          completed: false,
        })),
      };
    });

    const sessionProgramId = routine ? (routine.programId ?? viewingProgram?.id) : undefined;
    const sessionProgramName = sessionProgramId
      ? (programMap.get(sessionProgramId)?.name ?? viewingProgram?.name)
      : undefined;

    const newSession: WorkoutSession = {
      id: `ws-${crypto.randomUUID()}`,
      ...(sessionProgramId ? { programId: sessionProgramId } : {}),
      ...(sessionProgramName ? { programName: sessionProgramName } : {}),
      routineId: routine?.id,
      routineName: routine?.name ?? 'Treino Livre',
      status: 'active',
      date: getLocalDateString(),
      startedAt: new Date().toISOString(),
      durationSec: 0,
      exercises: exerciseLogs,
      totalVolumeKg: 0,
      totalReps: 0,
      totalSets: 0,
      lumbarScore: null,
    };

    await db.workoutSessions.put(newSession);
    onOpenActiveSession();
  }

  async function duplicateRoutine(routine: Routine) {
    const targetProgramId = routine.programId ?? viewingProgram?.id;
    const nextOrder = viewingRoutines.reduce((max, r) => Math.max(max, r.order), -1) + 1;
    await db.routines.put({
      ...routine,
      id: `rt-${crypto.randomUUID()}`,
      programId: targetProgramId,
      name: `${routine.name} (Cópia)`,
      order: nextOrder,
      exercises: deepCloneRoutineExercises(routine.exercises),
      updatedAt: new Date().toISOString(),
    });
  }

  async function handleDeleteRoutine() {
    if (!deleteRoutineTarget) return;
    await db.routines.delete(deleteRoutineTarget.id);
    setDeleteRoutineTarget(null);
  }

  async function handleDismissTendonBanner() {
    await db.appMeta.put({ key: 'tendonSuggestionDismissed', value: 'true' });
  }

  return (
    <AppShell
      title="Treinos"
      subtitle="Programas, rotinas editáveis, execução e histórico"
      headerRight={
        <button
          type="button"
          onClick={() => void startSessionFromRoutine()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#84CC16] text-black text-xs font-bold hover:bg-lime-400"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          {activeSession ? 'Retomar' : 'Treino Livre'}
        </button>
      }
    >
      {activeSession && (
        <button
          type="button"
          onClick={onOpenActiveSession}
          className="w-full text-left p-3.5 rounded-2xl bg-[#84CC16]/15 border border-[#84CC16]/40 flex items-center justify-between gap-3"
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#84CC16]">
              Treino em Andamento
            </p>
            <p className="text-sm font-semibold text-[#F4F4F6] mt-0.5">
              {activeSession.routineName}
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-[#84CC16] text-black text-xs font-bold shrink-0">
            Abrir
          </span>
        </button>
      )}

      {/* Sub-navegação */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#16161A] border border-[#25252C]">
        {(
          [
            ['routines', `Rotinas (${viewingRoutines.length})`],
            ['history', `Histórico (${completedSessions.length})`],
            ['exercises', 'Exercícios'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`py-2 rounded-xl text-xs font-semibold transition-colors ${
              subTab === id
                ? 'bg-[#25252C] text-[#F4F4F6]'
                : 'text-[#9CA3AF] hover:text-[#F4F4F6]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'routines' && (
        <div className="space-y-3">
          {/* Card do Programa em Destaque */}
          {allPrograms.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Layers className="w-6 h-6" />}
                title="Nenhum programa cadastrado"
                description="Crie um programa para agrupar suas rotinas de treino, alternar blocos e acompanhar a rotação."
                action={
                  <button
                    type="button"
                    onClick={() => openProgramForm('create')}
                    className="px-4 py-2 rounded-xl bg-[#84CC16] text-black text-xs font-bold hover:bg-lime-400"
                  >
                    Criar Programa
                  </button>
                }
              />
            </Card>
          ) : (
            viewingProgram && (
              <Card
                className={`space-y-3 ${
                  viewingProgram.isActive && !viewingProgram.isArchived
                    ? 'border-[#84CC16]/35'
                    : viewingProgram.isArchived
                      ? 'border-[#F97316]/35'
                      : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-bold text-[#F4F4F6] truncate">
                        {viewingProgram.name}
                      </h2>
                      {viewingProgram.isArchived ? (
                        <Badge tone="orange">Arquivado</Badge>
                      ) : viewingProgram.isActive ? (
                        <Badge tone="lime">Programa Ativo</Badge>
                      ) : (
                        <Badge tone="neutral">Visualizando</Badge>
                      )}
                      <span className="text-xs text-[#9CA3AF]">
                        {viewingRoutines.length}{' '}
                        {viewingRoutines.length === 1 ? 'rotina' : 'rotinas'}
                      </span>
                    </div>
                    {viewingProgram.description && (
                      <p className="text-xs text-[#9CA3AF] leading-snug">
                        {viewingProgram.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <select
                    aria-label="Selecionar programa"
                    value={viewingProgram.id}
                    onChange={(e) => setSelectedProgramId(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-xs font-medium text-[#F4F4F6] focus:outline-none focus:border-[#F97316]"
                  >
                    {orderedProgramsForSelect.nonArchived.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.isActive ? `${p.name} (Ativo)` : p.name}
                      </option>
                    ))}
                    {orderedProgramsForSelect.archived.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} [Arquivado]
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openProgramForm('create')}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-xs font-semibold text-[#84CC16] hover:bg-[#272730]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Novo
                    </button>
                    <button
                      type="button"
                      onClick={() => setProgramManagerOpen(true)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-xs font-semibold text-[#F4F4F6] hover:bg-[#272730]"
                    >
                      <FolderKanban className="w-3.5 h-3.5 text-[#F97316]" />
                      Gerenciar
                    </button>
                  </div>
                </div>

                {!viewingProgram.isActive && !viewingProgram.isArchived && (
                  <button
                    type="button"
                    onClick={() => void setActiveProgram(db, viewingProgram.id)}
                    className="w-full py-2 px-3 rounded-xl bg-[#84CC16] hover:bg-lime-400 text-black text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Tornar Programa Ativo
                  </button>
                )}

                {viewingProgram.isArchived && (
                  <button
                    type="button"
                    onClick={() => void unarchiveProgram(db, viewingProgram.id)}
                    className="w-full py-2 px-3 rounded-xl bg-[#F97316] hover:bg-orange-400 text-black text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ArchiveRestore className="w-4 h-4" />
                    Desarquivar
                  </button>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#22222A]">
                  <button
                    type="button"
                    onClick={() => openProgramForm('edit', viewingProgram)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-xs font-medium text-[#D1D5DB] hover:text-white"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => openProgramForm('duplicate', viewingProgram)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-xs font-medium text-[#D1D5DB] hover:text-white"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Duplicar
                  </button>
                  {!viewingProgram.isArchived ? (
                    <button
                      type="button"
                      onClick={() => void archiveProgram(db, viewingProgram.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-xs font-medium text-[#F97316] hover:border-[#F97316]/50"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      Arquivar
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void unarchiveProgram(db, viewingProgram.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-xs font-medium text-[#84CC16] hover:border-[#84CC16]/50"
                    >
                      <ArchiveRestore className="w-3.5 h-3.5" />
                      Desarquivar
                    </button>
                  )}
                </div>
              </Card>
            )
          )}

          {/* Card de Próximo Treino Sugerido */}
          {nextRoutineSuggestion && (
            <Card className="p-3.5 border-[#84CC16]/35 bg-[#84CC16]/10">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[0.75rem] font-bold uppercase tracking-wider text-[#84CC16]">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Próximo treino sugerido</span>
                  </div>
                  <p className="text-sm font-bold text-[#F4F4F6] truncate mt-0.5">
                    {nextRoutineSuggestion.routine.name}
                  </p>
                  <p className="text-xs text-[#9CA3AF] truncate mt-0.5">
                    {nextRoutineSuggestion.lastCompletedSession
                      ? `Último concluído: ${nextRoutineSuggestion.lastCompletedSession.routineName}`
                      : 'Início da rotação do programa'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRequestStartRoutine(nextRoutineSuggestion.routine)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#84CC16] hover:bg-lime-400 text-black text-xs font-bold transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Iniciar
                </button>
              </div>
            </Card>
          )}

          {(viewingProgram || viewingRoutines.length > 0) && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#9CA3AF]">
                Alterne a ordem das fichas ou edite exercícios livremente
              </p>
              {viewingProgram && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingRoutine(null);
                    setEditorOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-xs font-semibold text-[#84CC16] hover:bg-[#272730]"
                >
                  <Plus className="w-4 h-4" />
                  Nova Rotina
                </button>
              )}
            </div>
          )}

          {showTendonBanner && (
            <Card className="p-3.5 border-sky-500/30 bg-sky-500/5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F4F4F6]">
                      Bloco Tendões (opcional)
                    </p>
                    <p className="text-[0.75rem] text-[#9CA3AF] mt-0.5 leading-snug">
                      Protocolos de isometria, excêntrico e HSR disponíveis para anexar às suas
                      rotinas sem alterar seus exercícios atuais.
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void handleDismissTendonBanner()}
                  className="px-3 py-1.5 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-xs font-medium text-[#9CA3AF] hover:text-white"
                >
                  Dispensar
                </button>
                <button
                  type="button"
                  onClick={() => setTendonModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-[#38BDF8] text-black text-xs font-bold hover:bg-sky-300"
                >
                  Revisar sugestão
                </button>
              </div>
            </Card>
          )}

          {viewingRoutines.length === 0 ? (
            viewingProgram ? (
              <Card>
                <EmptyState
                  icon={<Dumbbell className="w-6 h-6" />}
                  title="Nenhuma rotina neste programa"
                  description="Crie sua primeira rotina (Treino A, Treino B...) para iniciar seus treinos em um toque."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRoutine(null);
                        setEditorOpen(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-[#84CC16] text-black text-xs font-bold"
                    >
                      Criar Rotina
                    </button>
                  }
                />
              </Card>
            ) : null
          ) : (
            viewingRoutines.map((routine, routineIndex) => {
              const hasNonMain = routine.exercises.some(
                (item) => getExerciseSection(item) !== 'main'
              );
              const groupedSections = WORKOUT_SECTIONS.map((section) => ({
                section,
                items: routine.exercises.filter(
                  (item) => getExerciseSection(item) === section
                ),
              })).filter((grp) => grp.items.length > 0);
              const targetProgramId = routine.programId ?? viewingProgram?.id;

              return (
                <Card key={routine.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#F4F4F6] truncate">
                        {routine.name}
                      </h2>
                      {routine.description && (
                        <p className="text-xs text-[#9CA3AF] mt-0.5">{routine.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={!targetProgramId || routineIndex === 0}
                        onClick={() => {
                          if (targetProgramId) {
                            void moveRoutineInProgram(db, targetProgramId, routine.id, -1);
                          }
                        }}
                        aria-label="Mover rotina para cima"
                        className="p-2 rounded-xl text-[#9CA3AF] hover:text-white hover:bg-[#1E1E24] disabled:opacity-30"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={
                          !targetProgramId || routineIndex === viewingRoutines.length - 1
                        }
                        onClick={() => {
                          if (targetProgramId) {
                            void moveRoutineInProgram(db, targetProgramId, routine.id, 1);
                          }
                        }}
                        aria-label="Mover rotina para baixo"
                        className="p-2 rounded-xl text-[#9CA3AF] hover:text-white hover:bg-[#1E1E24] disabled:opacity-30"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRoutine(routine);
                          setEditorOpen(true);
                        }}
                        aria-label="Editar rotina"
                        className="p-2 rounded-xl text-[#9CA3AF] hover:text-white hover:bg-[#1E1E24]"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void duplicateRoutine(routine)}
                        aria-label="Duplicar rotina"
                        className="p-2 rounded-xl text-[#9CA3AF] hover:text-white hover:bg-[#1E1E24]"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteRoutineTarget(routine)}
                        aria-label="Excluir rotina"
                        className="p-2 rounded-xl text-red-400/80 hover:text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {groupedSections.map(({ section, items }) => (
                      <div key={section} className="space-y-1">
                        {(hasNonMain || groupedSections.length > 1) && (
                          <SectionHeader
                            size="sm"
                            title={WORKOUT_SECTION_LABELS[section]}
                            count={items.length}
                            hint={section === 'main' ? undefined : 'opcional'}
                            collapsed={collapsedSections.has(`${routine.id}:${section}`)}
                            onToggle={
                              groupedSections.length > 1
                                ? () => toggleSection(`${routine.id}:${section}`)
                                : undefined
                            }
                          />
                        )}

                        {!collapsedSections.has(`${routine.id}:${section}`) && items.map((item, idx) => {
                          const ex = exerciseMap.get(item.exerciseId);
                          const mode = getTrackingMode({
                            trackingMode: item.trackingMode ?? ex?.trackingMode,
                          });
                          const prev = isMainSection(item)
                            ? getPreviousExercisePerformance(
                                completedSessions,
                                item.exerciseId,
                                section
                              )
                            : null;
                          const prevShort = prev
                            ? mode === 'reps'
                              ? prev.summary.split(' · ')[0]
                              : prev.summary
                            : null;

                          return (
                            <div
                              key={`${section}-${item.exerciseId}-${idx}`}
                              className="py-1.5 border-t border-[#22222A] space-y-0.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                                  {ex ? (
                                    <button
                                      type="button"
                                      onClick={() => setGuideExercise(ex)}
                                      className="text-[#D1D5DB] hover:text-[#F97316] truncate font-medium text-left transition-colors"
                                    >
                                      {ex.name}
                                    </button>
                                  ) : (
                                    <span className="text-[#D1D5DB] truncate font-medium">
                                      Exercício
                                    </span>
                                  )}
                                  {ex?.tendonProtocol && (
                                    <Badge
                                      tone={TENDON_PROTOCOL_BADGE_TONES[ex.tendonProtocol]}
                                      className="text-[0.6875rem] px-1.5 py-0 shrink-0"
                                    >
                                      {TENDON_PROTOCOL_SHORT_LABELS[ex.tendonProtocol]}
                                    </Badge>
                                  )}
                                  {ex && (
                                    <button
                                      type="button"
                                      onClick={() => setGuideExercise(ex)}
                                      aria-label={`Ver guia visual de ${ex.name}`}
                                      title="Ver músculos e execução"
                                      className="p-1 rounded-lg text-[#9CA3AF] hover:text-[#F97316] hover:bg-[#1E1E24] shrink-0 transition-colors"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                                <span className="text-[#9CA3AF] shrink-0 tabular-nums text-right">
                                  {formatPrescription(item, ex)}
                                  {prevShort ? ` · Últ: ${prevShort}` : ''}
                                </span>
                              </div>
                              {item.notes && (
                                <p className="text-[0.75rem] text-[#9CA3AF] leading-snug">
                                  {item.notes}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRequestStartRoutine(routine)}
                    className="w-full py-2.5 rounded-xl bg-[#84CC16] hover:bg-lime-400 text-black text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {activeSession ? 'Retomar Treino Ativo' : 'Iniciar esta Rotina'}
                  </button>
                </Card>
              );
            })
          )}
        </div>
      )}

      {subTab === 'history' && (
        <WorkoutHistoryList sessions={sessions} programs={allPrograms} />
      )}

      {subTab === 'exercises' && <ExerciseCatalogView exercises={exercises} />}

      <ProgramFormModal
        open={programFormState.open}
        onClose={() => setProgramFormState((prev) => ({ ...prev, open: false }))}
        mode={programFormState.mode}
        programs={allPrograms}
        targetProgram={programFormState.targetProgram}
        onSaved={(savedProgramId) => setSelectedProgramId(savedProgramId)}
      />

      <ProgramManagerModal
        open={programManagerOpen}
        onClose={() => setProgramManagerOpen(false)}
        programs={allPrograms}
        routines={routines}
        viewingProgramId={viewingProgram?.id ?? null}
        onSelectProgram={(programId) => setSelectedProgramId(programId)}
        onRequestCreate={() => openProgramForm('create')}
        onRequestEdit={(program) => openProgramForm('edit', program)}
        onRequestDuplicate={(program) => openProgramForm('duplicate', program)}
      />

      <RoutineEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        routine={editingRoutine}
        exercises={exercises}
        nextOrder={viewingRoutines.reduce((max, r) => Math.max(max, r.order), -1) + 1}
        programId={viewingProgram?.id}
      />

      <StartWorkoutModal
        open={pendingStartRoutine !== null}
        onClose={() => setPendingStartRoutine(null)}
        routine={pendingStartRoutine}
        exercises={exercises}
        onConfirm={(opts) => {
          const target = pendingStartRoutine;
          setPendingStartRoutine(null);
          if (target) {
            void startSessionFromRoutine(target, opts);
          }
        }}
      />

      <ConfirmDialog
        open={deleteRoutineTarget !== null}
        onClose={() => setDeleteRoutineTarget(null)}
        onConfirm={handleDeleteRoutine}
        title="Excluir rotina?"
        description={`A rotina "${deleteRoutineTarget?.name}" será removida. Seu histórico de treinos já realizados não será afetado.`}
        confirmLabel="Excluir"
      />

      <ExerciseVisualGuideModal
        open={guideExercise !== null}
        onClose={() => setGuideExercise(null)}
        exercise={guideExercise}
      />

      <TendonSuggestionModal
        open={tendonModalOpen}
        onClose={() => setTendonModalOpen(false)}
        routines={viewingRoutines}
        exercises={exercises}
      />
    </AppShell>
  );
}
