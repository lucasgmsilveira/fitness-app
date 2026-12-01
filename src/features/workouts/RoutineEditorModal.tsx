import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { db } from '../../db/database';
import {
  appendTendonSuggestionsToRoutine,
  COOLDOWN_TEMPLATES,
  TENDON_BLOCK_SUGGESTIONS,
  WARMUP_TEMPLATES,
  type TendonBlockKey,
} from '../../db/seed';
import {
  TENDON_PROTOCOL_SHORT_LABELS,
  TRACKING_MODES,
  TRACKING_MODE_LABELS,
  WORKOUT_SECTIONS,
  WORKOUT_SECTION_LABELS,
  type Exercise,
  type Routine,
  type RoutineExercise,
  type TrackingMode,
  type WorkoutSection,
} from '../../db/types';
import {
  getExerciseSection,
  getTrackingMode,
  TENDON_PROTOCOL_BADGE_TONES,
} from '../../utils/workoutStats';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { ExercisePickerModal } from './ExercisePickerModal';

interface RoutineEditorModalProps {
  open: boolean;
  onClose: () => void;
  routine: Routine | null;
  exercises: Exercise[];
  nextOrder: number;
  programId?: string;
}

const SECTION_RANK: Record<WorkoutSection, number> = {
  warmup: 0,
  main: 1,
  cooldown: 2,
};

const SECTION_DESCRIPTIONS: Record<WorkoutSection, { hint?: string; note?: string }> = {
  warmup: {
    hint: 'opcional',
    note: 'Não contabilizado em volume e PRs',
  },
  main: {},
  cooldown: {
    hint: 'opcional',
    note: 'Não contabilizado em volume e PRs',
  },
};

function sortItemsBySection(list: RoutineExercise[]): RoutineExercise[] {
  return [...list].sort(
    (a, b) => SECTION_RANK[getExerciseSection(a)] - SECTION_RANK[getExerciseSection(b)]
  );
}

export function RoutineEditorModal({
  open,
  onClose,
  routine,
  exercises,
  nextOrder,
  programId,
}: RoutineEditorModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [items, setItems] = useState<RoutineExercise[]>([]);
  const [pickerSection, setPickerSection] = useState<WorkoutSection | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Set<WorkoutSection>>(
    () => new Set()
  );
  function toggleSection(section: WorkoutSection) {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });
  }

  useEffect(() => {
    if (!open) return;
    if (routine) {
      setName(routine.name);
      setDescription(routine.description || '');
      setItems(
        sortItemsBySection(
          routine.exercises.map((item) => ({
            ...item,
            section: getExerciseSection(item),
            trackingMode: getTrackingMode(item),
          }))
        )
      );
    } else {
      setName('');
      setDescription('');
      setItems([]);
    }
    setPickerSection(null);
  }, [open, routine]);

  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));

  function addExercise(ex: Exercise) {
    const targetSection = pickerSection ?? 'main';
    const mode: TrackingMode = ex.trackingMode ?? 'reps';

    let newItem: RoutineExercise;
    if (mode === 'time') {
      const dur = ex.defaultDurationSec ?? (ex.tendonProtocol === 'isometric' ? 45 : 30);
      newItem = {
        exerciseId: ex.id,
        section: targetSection,
        trackingMode: 'time',
        targetSets: ex.tendonProtocol === 'isometric' ? 5 : 1,
        targetDurationSec: dur,
        targetReps: `${dur}s`,
        tempo: ex.defaultTempo,
        restSec: ex.defaultRestSec || 30,
      };
    } else if (mode === 'cardio') {
      newItem = {
        exerciseId: ex.id,
        section: targetSection,
        trackingMode: 'cardio',
        targetSets: 1,
        targetDurationSec: 300,
        targetSpeedKmh: 5,
        targetInclinePct: 1,
        targetReps: '5 min',
        restSec: ex.defaultRestSec || 30,
      };
    } else {
      newItem = {
        exerciseId: ex.id,
        section: targetSection,
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '8-12',
        tempo: ex.defaultTempo,
        restSec: ex.defaultRestSec || 90,
      };
    }

    setItems((prev) => sortItemsBySection([...prev, newItem]));
  }

  function updateItem(index: number, patch: Partial<RoutineExercise>) {
    setItems((prev) =>
      sortItemsBySection(
        prev.map((item, i) => (i === index ? { ...item, ...patch } : item))
      )
    );
  }

  function changeItemMode(index: number, nextMode: TrackingMode) {
    const current = items[index];
    if (!current) return;
    if (nextMode === 'time') {
      const sec = current.targetDurationSec ?? 30;
      updateItem(index, {
        trackingMode: 'time',
        targetSets: current.targetSets || 1,
        targetDurationSec: sec,
        targetReps: `${sec}s`,
        restSec: current.restSec || 30,
      });
      return;
    }
    if (nextMode === 'cardio') {
      const sec =
        current.targetDurationSec && current.targetDurationSec >= 60
          ? current.targetDurationSec
          : 300;
      const mins = Math.max(1, Math.round(sec / 60));
      updateItem(index, {
        trackingMode: 'cardio',
        targetSets: 1,
        targetDurationSec: mins * 60,
        targetReps: `${mins} min`,
        targetSpeedKmh: current.targetSpeedKmh ?? 5,
        targetInclinePct: current.targetInclinePct ?? 1,
        restSec: current.restSec || 30,
      });
      return;
    }

    const cleanReps =
      !current.targetReps ||
      current.targetReps.endsWith('s') ||
      current.targetReps.endsWith('min')
        ? '8-12'
        : current.targetReps;
    updateItem(index, {
      trackingMode: 'reps',
      targetSets: current.targetSets || 3,
      targetReps: cleanReps,
      restSec: current.restSec || 90,
    });
  }

  function moveItemInSection(section: WorkoutSection, posInSection: number, dir: -1 | 1) {
    setItems((prev) => {
      const sectionIndices = prev
        .map((it, idx) => (getExerciseSection(it) === section ? idx : -1))
        .filter((idx) => idx >= 0);
      const fromIdx = sectionIndices[posInSection];
      const toIdx = sectionIndices[posInSection + dir];
      if (fromIdx === undefined || toIdx === undefined) return prev;
      const copy = [...prev];
      const tmp = copy[fromIdx];
      copy[fromIdx] = copy[toIdx];
      copy[toIdx] = tmp;
      return copy;
    });
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  function applySectionTemplate(section: 'warmup' | 'cooldown', variant: 'upper' | 'lower') {
    const source =
      section === 'warmup' ? WARMUP_TEMPLATES[variant] : COOLDOWN_TEMPLATES[variant];
    const cloned: RoutineExercise[] = source.map((t) => ({
      ...t,
      section,
      trackingMode: getTrackingMode(t),
    }));

    setItems((prev) => {
      const kept = prev.filter((item) => getExerciseSection(item) !== section);
      return sortItemsBySection([...kept, ...cloned]);
    });
  }

  function applyTendonSuggestion(key: TendonBlockKey) {
    const suggestion = TENDON_BLOCK_SUGGESTIONS[key];
    setItems((prev) => {
      const draftRoutine: Routine = {
        id: routine?.id ?? 'draft',
        name: name || 'Rascunho',
        order: routine?.order ?? nextOrder,
        exercises: prev,
        updatedAt: new Date().toISOString(),
      };
      const { routine: nextRoutine, addedCount } = appendTendonSuggestionsToRoutine(
        draftRoutine,
        suggestion.exercises
      );
      if (addedCount === 0) return prev;
      return sortItemsBySection(
        nextRoutine.exercises.map((item) => ({
          ...item,
          section: getExerciseSection(item),
          trackingMode: getTrackingMode(item),
        }))
      );
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;

    const normalizedExercises = sortItemsBySection(items).map((item) => ({
      ...item,
      section: getExerciseSection(item),
      trackingMode: getTrackingMode(item),
      tempo: item.tempo?.trim() || undefined,
      notes: item.notes?.trim() || undefined,
    }));

    const payload: Routine = {
      id: routine?.id ?? `rt-${crypto.randomUUID()}`,
      programId: routine?.programId ?? programId,
      name: cleanName,
      description: description.trim() || undefined,
      order: routine?.order ?? nextOrder,
      exercises: normalizedExercises,
      updatedAt: new Date().toISOString(),
    };
    await db.routines.put(payload);
    onClose();
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={routine ? 'Editar Rotina' : 'Nova Rotina de Treino'}
        maxWidthClass="sm:max-w-xl"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm bg-[#1E1E24] text-[#D1D5DB]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="routine-editor-form"
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#84CC16] text-black hover:bg-lime-400"
            >
              Salvar Rotina
            </button>
          </div>
        }
      >
        <form id="routine-editor-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs text-[#9CA3AF] mb-1">Nome da rotina</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Treino A — Superiores"
              className="w-full px-3 py-2.5 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-sm text-[#F4F4F6] focus:outline-none focus:border-[#F97316]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#9CA3AF] mb-1">Descrição / Foco (opcional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Priorizar controle excêntrico e postura"
              className="w-full px-3 py-2.5 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-sm text-[#F4F4F6]"
            />
          </div>

          <div className="space-y-4">
            {WORKOUT_SECTIONS.map((section) => {
              const sectionEntries = items
                .map((item, idx) => ({ item, idx }))
                .filter(({ item }) => getExerciseSection(item) === section);
              const meta = SECTION_DESCRIPTIONS[section];
              const collapsed = collapsedSections.has(section);

              return (
                <div
                  key={section}
                  className="rounded-2xl bg-[#141418] border border-[#25252C] p-3 space-y-2.5"
                >
                  <SectionHeader
                    title={WORKOUT_SECTION_LABELS[section]}
                    count={sectionEntries.length}
                    hint={meta.hint}
                    collapsed={collapsed}
                    onToggle={() => toggleSection(section)}
                    actions={
                      <button
                        type="button"
                        onClick={() => setPickerSection(section)}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#84CC16]/15 text-[#84CC16] border border-[#84CC16]/30 text-xs font-semibold hover:bg-[#84CC16]/25"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Adicionar
                      </button>
                    }
                  />
                  {!collapsed && meta.note && (
                    <p className="text-[0.75rem] text-[#6B7280] -mt-1">{meta.note}</p>
                  )}

                  {!collapsed && (<>
                  {(section === 'warmup' || section === 'cooldown') && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => applySectionTemplate(section, 'upper')}
                        className="px-2.5 py-1 rounded-lg bg-[#1E1E24] border border-[#2C2C35] text-[0.75rem] text-[#D1D5DB] hover:text-white hover:border-[#38BDF8]/50"
                      >
                        Aplicar Modelo Superiores
                      </button>
                      <button
                        type="button"
                        onClick={() => applySectionTemplate(section, 'lower')}
                        className="px-2.5 py-1 rounded-lg bg-[#1E1E24] border border-[#2C2C35] text-[0.75rem] text-[#D1D5DB] hover:text-white hover:border-[#38BDF8]/50"
                      >
                        Aplicar Modelo Inferiores
                      </button>
                    </div>
                  )}

                  {section === 'main' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[0.75rem] text-[#9CA3AF]">+ Tendões:</span>
                      {(
                        [
                          ['A', 'Sup 1'],
                          ['B', 'Inf 1'],
                          ['C', 'Sup 2'],
                          ['D', 'Inf 2'],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => applyTendonSuggestion(key)}
                          className="px-2 py-1 rounded-lg bg-[#1E1E24] border border-[#2C2C35] text-[0.75rem] text-[#D1D5DB] hover:text-white hover:border-[#F97316]/50"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}

                  {sectionEntries.length === 0 ? (
                    <div className="p-3.5 rounded-xl border border-dashed border-[#2C2C35] text-center text-xs text-[#6B7280]">
                      Nenhum exercício neste bloco.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {sectionEntries.map(({ item, idx }, posInSection) => {
                        const ex = exerciseMap.get(item.exerciseId);
                        const mode = getTrackingMode(item);
                        const durationMin =
                          Math.round(((item.targetDurationSec ?? 300) / 60) * 10) / 10;

                        return (
                          <div
                            key={`${item.exerciseId}-${idx}`}
                            className="p-3 rounded-xl bg-[#1E1E24] border border-[#2A2A33] space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="text-sm font-medium text-[#F4F4F6] truncate">
                                    {posInSection + 1}. {ex?.name ?? 'Exercício removido'}
                                  </p>
                                  {ex?.tendonProtocol && (
                                    <Badge
                                      tone={TENDON_PROTOCOL_BADGE_TONES[ex.tendonProtocol]}
                                      className="text-[0.6875rem] px-1.5 py-0 shrink-0"
                                    >
                                      {TENDON_PROTOCOL_SHORT_LABELS[ex.tendonProtocol]}
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-[0.8125rem] text-[#9CA3AF]">
                                  {ex ? `${ex.muscleGroup} · ${ex.equipment}` : item.exerciseId}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => moveItemInSection(section, posInSection, -1)}
                                  disabled={posInSection === 0}
                                  className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white disabled:opacity-30"
                                  aria-label="Mover para cima"
                                >
                                  <ArrowUp className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveItemInSection(section, posInSection, 1)}
                                  disabled={posInSection === sectionEntries.length - 1}
                                  className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white disabled:opacity-30"
                                  aria-label="Mover para baixo"
                                >
                                  <ArrowDown className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeItem(idx)}
                                  className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/10"
                                  aria-label="Remover exercício"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[0.75rem] text-[#9CA3AF] mb-0.5">
                                  Bloco
                                </label>
                                <select
                                  value={section}
                                  onChange={(e) =>
                                    updateItem(idx, {
                                      section: e.target.value as WorkoutSection,
                                    })
                                  }
                                  aria-label="Bloco do exercício"
                                  className="w-full px-2 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C35] text-xs text-[#D1D5DB]"
                                >
                                  {WORKOUT_SECTIONS.map((sec) => (
                                    <option key={sec} value={sec}>
                                      {WORKOUT_SECTION_LABELS[sec]}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="block text-[0.75rem] text-[#9CA3AF] mb-0.5">
                                  Modo
                                </label>
                                <select
                                  value={mode}
                                  onChange={(e) =>
                                    changeItemMode(idx, e.target.value as TrackingMode)
                                  }
                                  aria-label="Modo de registro"
                                  className="w-full px-2 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C35] text-xs text-[#D1D5DB]"
                                >
                                  {TRACKING_MODES.map((m) => (
                                    <option key={m} value={m}>
                                      {TRACKING_MODE_LABELS[m]}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            {mode === 'reps' && (
                              <div className="space-y-2">
                                <div className="grid grid-cols-3 gap-2">
                                  <div>
                                    <label className="block text-[0.75rem] text-[#9CA3AF] mb-0.5">
                                      Séries
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={15}
                                      value={item.targetSets}
                                      onChange={(e) =>
                                        updateItem(idx, {
                                          targetSets: Math.max(1, Number(e.target.value) || 1),
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C35] text-xs text-[#F4F4F6]"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[0.75rem] text-[#9CA3AF] mb-0.5">
                                      Reps alvo
                                    </label>
                                    <input
                                      type="text"
                                      value={item.targetReps}
                                      onChange={(e) =>
                                        updateItem(idx, { targetReps: e.target.value })
                                      }
                                      placeholder="8-12"
                                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C35] text-xs text-[#F4F4F6]"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[0.75rem] text-[#9CA3AF] mb-0.5">
                                      Descanso (s)
                                    </label>
                                    <input
                                      type="number"
                                      min={15}
                                      max={600}
                                      value={item.restSec}
                                      onChange={(e) =>
                                        updateItem(idx, {
                                          restSec: Math.max(15, Number(e.target.value) || 60),
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C35] text-xs text-[#F4F4F6]"
                                    />
                                  </div>
                                </div>
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <label className="block text-[0.75rem] text-[#9CA3AF]">
                                      Cadência (C-P-E, opc.)
                                    </label>
                                    <div className="flex items-center gap-1">
                                      {(['3-0-3', '1-0-4'] as const).map((preset) => (
                                        <button
                                          key={preset}
                                          type="button"
                                          onClick={() => updateItem(idx, { tempo: preset })}
                                          className={`px-2 py-0.5 rounded-md text-[0.6875rem] font-medium border transition-colors ${
                                            item.tempo === preset
                                              ? 'bg-[#F97316]/20 text-[#F97316] border-[#F97316]/50'
                                              : 'bg-[#141418] text-[#9CA3AF] border-[#2C2C35] hover:text-white'
                                          }`}
                                        >
                                          {preset}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                  <input
                                    type="text"
                                    value={item.tempo ?? ''}
                                    onChange={(e) => updateItem(idx, { tempo: e.target.value })}
                                    placeholder="Ex.: 3-0-3 ou 1-0-4"
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C35] text-xs text-[#F4F4F6] placeholder-[#6B7280]"
                                  />
                                </div>
                              </div>
                            )}

                            {mode === 'time' && (
                              <div className="space-y-2">
                                <div className="grid grid-cols-3 gap-2">
                                  <div>
                                    <label className="block text-[0.75rem] text-[#9CA3AF] mb-0.5">
                                      Séries
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={15}
                                      value={item.targetSets}
                                      onChange={(e) =>
                                        updateItem(idx, {
                                          targetSets: Math.max(1, Number(e.target.value) || 1),
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C35] text-xs text-[#F4F4F6]"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[0.75rem] text-[#9CA3AF] mb-0.5">
                                      Duração alvo (s)
                                    </label>
                                    <input
                                      type="number"
                                      min={5}
                                      max={1800}
                                      value={item.targetDurationSec ?? 30}
                                      onChange={(e) => {
                                        const sec = Math.max(5, Number(e.target.value) || 30);
                                        updateItem(idx, {
                                          targetDurationSec: sec,
                                          targetReps: `${sec}s`,
                                        });
                                      }}
                                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C35] text-xs text-[#F4F4F6]"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[0.75rem] text-[#9CA3AF] mb-0.5">
                                      Descanso (s)
                                    </label>
                                    <input
                                      type="number"
                                      min={15}
                                      max={600}
                                      value={item.restSec}
                                      onChange={(e) =>
                                        updateItem(idx, {
                                          restSec: Math.max(15, Number(e.target.value) || 30),
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C35] text-xs text-[#F4F4F6]"
                                    />
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[0.75rem] text-[#9CA3AF]">
                                    Duração rápida:
                                  </span>
                                  {[30, 45, 60].map((sec) => (
                                    <button
                                      key={sec}
                                      type="button"
                                      onClick={() =>
                                        updateItem(idx, {
                                          targetDurationSec: sec,
                                          targetReps: `${sec}s`,
                                        })
                                      }
                                      className={`px-2 py-0.5 rounded-md text-[0.6875rem] font-medium border transition-colors ${
                                        (item.targetDurationSec ?? 30) === sec
                                          ? 'bg-[#38BDF8]/20 text-[#38BDF8] border-[#38BDF8]/50'
                                          : 'bg-[#141418] text-[#9CA3AF] border-[#2C2C35] hover:text-white'
                                      }`}
                                    >
                                      {sec}s
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {mode === 'cardio' && (
                              <div className="grid grid-cols-3 gap-2">
                                <div>
                                  <label className="block text-[0.75rem] text-[#9CA3AF] mb-0.5">
                                    Duração (min)
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={180}
                                    step="any"
                                    value={durationMin}
                                    onChange={(e) => {
                                      const min = Math.max(1, Number(e.target.value) || 1);
                                      updateItem(idx, {
                                        targetDurationSec: Math.round(min * 60),
                                        targetReps: `${min} min`,
                                      });
                                    }}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C35] text-xs text-[#F4F4F6]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[0.75rem] text-[#9CA3AF] mb-0.5">
                                    Vel. (km/h, opc.)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    placeholder="—"
                                    value={item.targetSpeedKmh ?? ''}
                                    onChange={(e) =>
                                      updateItem(idx, {
                                        targetSpeedKmh:
                                          e.target.value === ''
                                            ? undefined
                                            : Math.max(0, Number(e.target.value)),
                                      })
                                    }
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C35] text-xs text-[#F4F4F6]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[0.75rem] text-[#9CA3AF] mb-0.5">
                                    Incl. (%, opc.)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    placeholder="—"
                                    value={item.targetInclinePct ?? ''}
                                    onChange={(e) =>
                                      updateItem(idx, {
                                        targetInclinePct:
                                          e.target.value === ''
                                            ? undefined
                                            : Math.max(0, Number(e.target.value)),
                                      })
                                    }
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C35] text-xs text-[#F4F4F6]"
                                  />
                                </div>
                              </div>
                            )}

                            <input
                              type="text"
                              value={item.notes ?? ''}
                              onChange={(e) => updateItem(idx, { notes: e.target.value })}
                              placeholder="Nota opcional (técnica, ajuste, ritmo...)"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#141418] border border-[#2C2C35] text-xs text-[#F4F4F6] placeholder-[#6B7280] focus:outline-none focus:border-[#F97316]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                  </>)}
                </div>
              );
            })}
          </div>
        </form>
      </Modal>

      <ExercisePickerModal
        open={pickerSection !== null}
        onClose={() => setPickerSection(null)}
        exercises={exercises}
        onSelect={addExercise}
        defaultGroupFilter={
          pickerSection === 'warmup' || pickerSection === 'cooldown'
            ? 'Cardio/Mobilidade'
            : 'Todos'
        }
        title={
          pickerSection
            ? `Adicionar em ${WORKOUT_SECTION_LABELS[pickerSection]}`
            : 'Selecionar Exercício'
        }
      />
    </>
  );
}
