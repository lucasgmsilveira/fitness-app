import { useEffect, useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import type { Exercise, Routine, RoutineExercise } from '../../db/types';
import { getExerciseSection, getTrackingMode } from '../../utils/workoutStats';
import { Modal } from '../../components/ui/Modal';

interface StartWorkoutModalProps {
  open: boolean;
  onClose: () => void;
  routine: Routine | null;
  exercises: Exercise[];
  onConfirm: (options: { includeWarmup: boolean; includeCooldown: boolean }) => void;
}

function estimateSectionMinutes(
  items: RoutineExercise[],
  exerciseMap: Map<string, Exercise>
): number {
  let totalSec = 0;
  for (const item of items) {
    const meta = exerciseMap.get(item.exerciseId);
    const mode = item.trackingMode ?? meta?.trackingMode ?? 'reps';
    const sets = Math.max(1, item.targetSets);
    const setSec =
      mode === 'cardio'
        ? (item.targetDurationSec ?? 300)
        : mode === 'time'
          ? (item.targetDurationSec ?? 30)
          : 40;
    const restSec = sets > 1 ? (sets - 1) * (item.restSec ?? meta?.defaultRestSec ?? 30) : 0;
    totalSec += sets * setSec + restSec;
  }
  return Math.max(1, Math.round(totalSec / 60));
}

export function StartWorkoutModal({
  open,
  onClose,
  routine,
  exercises,
  onConfirm,
}: StartWorkoutModalProps) {
  const [includeWarmup, setIncludeWarmup] = useState(true);
  const [includeCooldown, setIncludeCooldown] = useState(true);

  const exerciseMap = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const { warmupItems, mainItems, cooldownItems } = useMemo(() => {
    const list = routine?.exercises ?? [];
    return {
      warmupItems: list.filter((item) => getExerciseSection(item) === 'warmup'),
      mainItems: list.filter((item) => getExerciseSection(item) === 'main'),
      cooldownItems: list.filter((item) => getExerciseSection(item) === 'cooldown'),
    };
  }, [routine]);

  useEffect(() => {
    if (!open) return;
    setIncludeWarmup(true);
    setIncludeCooldown(true);
  }, [open, routine?.id]);

  const warmupMinutes = useMemo(
    () => estimateSectionMinutes(warmupItems, exerciseMap),
    [warmupItems, exerciseMap]
  );
  const cooldownMinutes = useMemo(
    () => estimateSectionMinutes(cooldownItems, exerciseMap),
    [cooldownItems, exerciseMap]
  );

  function formatItemNames(items: RoutineExercise[]): string {
    return items
      .map((item) => {
        const meta = exerciseMap.get(item.exerciseId);
        const name = meta?.name ?? 'Exercício';
        const mode = getTrackingMode({ trackingMode: item.trackingMode ?? meta?.trackingMode });
        if (mode === 'cardio') {
          return `${name} (${Math.round((item.targetDurationSec ?? 300) / 60)} min)`;
        }
        return name;
      })
      .join(' · ');
  }

  return (
    <Modal
      open={open && routine !== null}
      onClose={onClose}
      title="Iniciar Treino"
      subtitle={routine?.name}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm bg-[#1E1E24] text-[#D1D5DB] hover:bg-[#272730]"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() =>
              onConfirm({
                includeWarmup: warmupItems.length > 0 ? includeWarmup : false,
                includeCooldown: cooldownItems.length > 0 ? includeCooldown : false,
              })
            }
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-bold bg-[#84CC16] text-black hover:bg-lime-400"
          >
            <Play className="w-4 h-4 fill-current" />
            Começar Treino
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-[#1E1E24] border border-[#2A2A33] p-2.5 text-center">
            <p className="text-[0.75rem] text-[#9CA3AF]">Aquecimento</p>
            <p className="text-base font-bold tabular-nums text-[#38BDF8] mt-0.5">
              {warmupItems.length}
            </p>
          </div>
          <div className="rounded-xl bg-[#1E1E24] border border-[#2A2A33] p-2.5 text-center">
            <p className="text-[0.75rem] text-[#9CA3AF]">Treino Principal</p>
            <p className="text-base font-bold tabular-nums text-[#F4F4F6] mt-0.5">
              {mainItems.length}
            </p>
          </div>
          <div className="rounded-xl bg-[#1E1E24] border border-[#2A2A33] p-2.5 text-center">
            <p className="text-[0.75rem] text-[#9CA3AF]">Volta à Calma</p>
            <p className="text-base font-bold tabular-nums text-[#84CC16] mt-0.5">
              {cooldownItems.length}
            </p>
          </div>
        </div>

        {warmupItems.length > 0 && (
          <div className="rounded-xl bg-[#1E1E24] border border-[#2A2A33] p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#F4F4F6]">Incluir Aquecimento</p>
                <p className="text-xs text-[#9CA3AF] mt-0.5">
                  {warmupItems.length} {warmupItems.length === 1 ? 'exercício' : 'exercícios'} · ~
                  {warmupMinutes} min estimados
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={includeWarmup}
                aria-label="Incluir Aquecimento"
                onClick={() => setIncludeWarmup((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  includeWarmup ? 'bg-[#38BDF8]' : 'bg-[#32323D]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    includeWarmup ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            <p className="text-[0.75rem] text-[#9CA3AF] leading-snug">
              {formatItemNames(warmupItems)}
            </p>
          </div>
        )}

        {cooldownItems.length > 0 && (
          <div className="rounded-xl bg-[#1E1E24] border border-[#2A2A33] p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#F4F4F6]">
                  Incluir Volta à Calma (opcional)
                </p>
                <p className="text-xs text-[#9CA3AF] mt-0.5">
                  {cooldownItems.length} {cooldownItems.length === 1 ? 'exercício' : 'exercícios'} · ~
                  {cooldownMinutes} min estimados
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={includeCooldown}
                aria-label="Incluir Volta à Calma"
                onClick={() => setIncludeCooldown((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  includeCooldown ? 'bg-[#84CC16]' : 'bg-[#32323D]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    includeCooldown ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            <p className="text-[0.75rem] text-[#9CA3AF] leading-snug">
              Opcional para conforto e mobilidade; não entra em volume nem PRs.
            </p>
            <p className="text-[0.75rem] text-[#6B7280] leading-snug">
              {formatItemNames(cooldownItems)}
            </p>
          </div>
        )}

        <p className="text-[0.75rem] text-[#6B7280]">
          Esta escolha vale apenas para a sessão de hoje e não altera a rotina salva.
        </p>
      </div>
    </Modal>
  );
}
