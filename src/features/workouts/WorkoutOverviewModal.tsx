import { useState } from 'react';
import { BookmarkPlus, CheckCircle2, Dumbbell, Flame, Layers, Timer, Trash2 } from 'lucide-react';
import {
  TENDON_PROTOCOL_SHORT_LABELS,
  WORKOUT_SECTIONS,
  WORKOUT_SECTION_LABELS,
  type WorkoutSession,
} from '../../db/types';
import {
  computeMainTimeSummary,
  computeSectionSummary,
  computeSessionTotals,
  formatSetSummary,
  formatTimeUnderTension,
  getExerciseSection,
  getTrackingMode,
  isMainSection,
  TENDON_PROTOCOL_BADGE_TONES,
} from '../../utils/workoutStats';
import { formatDuration } from '../../utils/date';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';

interface WorkoutOverviewModalProps {
  open: boolean;
  onClose: () => void;
  session: WorkoutSession;
  elapsedSec: number;
  onFinish: (lumbarScore: number | null, notes: string) => Promise<void>;
  onSaveAsRoutine: () => Promise<void>;
  onDiscard: () => Promise<void>;
}

export function WorkoutOverviewModal({
  open,
  onClose,
  session,
  elapsedSec,
  onFinish,
  onSaveAsRoutine,
  onDiscard,
}: WorkoutOverviewModalProps) {
  const [lumbarScore, setLumbarScore] = useState<number | null>(session.lumbarScore ?? 0);
  const [notes, setNotes] = useState(session.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [routineSavedMsg, setRoutineSavedMsg] = useState(false);

  const totals = computeSessionTotals(session.exercises);
  const timeSummary = computeMainTimeSummary(session.exercises);
  const sectionSummary = computeSectionSummary(session.exercises);
  const hasNonMain = session.exercises.some((ex) => !isMainSection(ex));

  const orderedExercises = WORKOUT_SECTIONS.flatMap((sec) =>
    session.exercises.filter((ex) => getExerciseSection(ex) === sec)
  );

  async function handleConfirmFinish() {
    setSaving(true);
    try {
      await onFinish(lumbarScore, notes.trim());
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveRoutine() {
    await onSaveAsRoutine();
    setRoutineSavedMsg(true);
    setTimeout(() => setRoutineSavedMsg(false), 2500);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Resumo do Treino"
      subtitle={`${session.routineName} · Duração ${formatDuration(elapsedSec)}`}
      maxWidthClass="sm:max-w-xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSaveRoutine()}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#1E1E24] text-xs font-medium text-[#D1D5DB] hover:bg-[#2A2A33]"
            >
              <BookmarkPlus className="w-4 h-4 text-[#84CC16]" />
              {routineSavedMsg ? 'Salvo como rotina!' : 'Salvar Rotina'}
            </button>
            <button
              type="button"
              onClick={() => void onDiscard()}
              className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl bg-red-500/10 text-xs font-medium text-red-400 hover:bg-red-500/20"
            >
              <Trash2 className="w-4 h-4" />
              Descartar
            </button>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleConfirmFinish()}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#84CC16] text-black text-sm font-bold hover:bg-lime-400 disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            {saving ? 'Salvando...' : 'Concluir Treino'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Totais estilo imagem 1 */}
        <div>
          <p className="text-[0.8125rem] font-semibold uppercase tracking-wider text-[#9CA3AF] mb-2">
            Seus Totais
          </p>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-[#1E1E24] border border-[#2A2A33] p-3 text-center">
              <Dumbbell className="w-4 h-4 text-[#9CA3AF] mx-auto mb-1" />
              <p className="text-[0.75rem] uppercase text-[#9CA3AF]">Volume</p>
              <p className="text-base font-bold tabular-nums text-[#F4F4F6]">
                {totals.totalVolumeKg} kg
              </p>
            </div>
            <div className="rounded-xl bg-[#1E1E24] border border-[#2A2A33] p-3 text-center">
              <Flame className="w-4 h-4 text-[#9CA3AF] mx-auto mb-1" />
              <p className="text-[0.75rem] uppercase text-[#9CA3AF]">Repetições</p>
              <p className="text-base font-bold tabular-nums text-[#F4F4F6]">
                {totals.totalReps}
              </p>
            </div>
            <div className="rounded-xl bg-[#1E1E24] border border-[#2A2A33] p-3 text-center">
              <Layers className="w-4 h-4 text-[#9CA3AF] mx-auto mb-1" />
              <p className="text-[0.75rem] uppercase text-[#9CA3AF]">Séries</p>
              <p className="text-base font-bold tabular-nums text-[#F4F4F6]">
                {totals.totalSets}
              </p>
            </div>
          </div>

          {timeSummary.hasTimeSets && (
            <div className="mt-2 rounded-xl bg-[#1E1E24] border border-sky-500/25 px-3 py-2 flex items-center gap-2 text-xs text-[#D1D5DB]">
              <Timer className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
              <span className="tabular-nums">
                Tempo sob tensão (Principal):{' '}
                <strong className="text-[#F4F4F6]">
                  {formatTimeUnderTension(timeSummary.totalTimeUnderTensionSec)}
                </strong>
                {timeSummary.maxHoldWeightKg !== null && (
                  <>
                    {' '}
                    · Carga máx:{' '}
                    <strong className="text-[#F4F4F6]">
                      {timeSummary.maxHoldWeightKg}kg
                    </strong>
                  </>
                )}
              </span>
            </div>
          )}

          {(hasNonMain || sectionSummary.hasWarmup || sectionSummary.hasCooldown) && (
            <div className="mt-2 space-y-1.5">
              <p className="text-[0.75rem] text-[#9CA3AF]">
                Totais calculados apenas sobre o Treino Principal
              </p>
              {(sectionSummary.hasWarmup || sectionSummary.hasCooldown) && (
                <div className="flex flex-wrap gap-1.5">
                  {sectionSummary.hasWarmup && (
                    <Badge tone="blue" className="text-[0.75rem]">
                      Aquecimento: {sectionSummary.warmupCompletedSets}{' '}
                      {sectionSummary.warmupCompletedSets === 1 ? 'série' : 'séries'}
                      {sectionSummary.warmupDurationSec > 0
                        ? ` · ${formatDuration(sectionSummary.warmupDurationSec)}`
                        : ''}
                    </Badge>
                  )}
                  {sectionSummary.hasCooldown && (
                    <Badge tone="lime" className="text-[0.75rem]">
                      Volta à Calma: {sectionSummary.cooldownCompletedSets}{' '}
                      {sectionSummary.cooldownCompletedSets === 1 ? 'série' : 'séries'}
                      {sectionSummary.cooldownDurationSec > 0
                        ? ` · ${formatDuration(sectionSummary.cooldownDurationSec)}`
                        : ''}
                    </Badge>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Check-in discreto de bem-estar / lombar */}
        <div className="rounded-xl bg-[#1E1E24] border border-[#2A2A33] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#F4F4F6]">
                Check-in pós-treino: Bem-estar / Lombar
              </p>
              <p className="text-[0.8125rem] text-[#9CA3AF]">
                0 = sem desconforto · 10 = desconforto alto (salvo só no seu dispositivo)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLumbarScore(lumbarScore === null ? 0 : null)}
              className="text-[0.8125rem] text-[#9CA3AF] underline"
            >
              {lumbarScore === null ? 'Marcar' : 'Omitir'}
            </button>
          </div>

          {lumbarScore !== null && (
            <div className="grid grid-cols-11 gap-1">
              {Array.from({ length: 11 }, (_, n) => {
                const selected = lumbarScore === n;
                const tone =
                  n <= 2
                    ? 'border-[#84CC16] bg-[#84CC16]/20 text-[#84CC16]'
                    : n <= 5
                      ? 'border-[#F97316] bg-[#F97316]/20 text-[#F97316]'
                      : 'border-red-500 bg-red-500/20 text-red-400';
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setLumbarScore(n)}
                    className={`py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      selected
                        ? tone
                        : 'bg-[#141418] border-[#2C2C35] text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          )}

          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Observações do treino, sensação articular ou técnica (opcional)..."
            className="w-full px-3 py-2 rounded-xl bg-[#141418] border border-[#2C2C35] text-xs text-[#F4F4F6] placeholder-[#6B7280] focus:outline-none focus:border-[#F97316]"
          />
        </div>

        {/* Lista de exercícios registrados */}
        <div className="space-y-2.5">
          <p className="text-[0.8125rem] font-semibold uppercase tracking-wider text-[#9CA3AF]">
            Exercícios Registrados
          </p>
          {orderedExercises.map((ex) => {
            const doneSets = ex.sets.filter((s) => s.completed);
            const section = getExerciseSection(ex);
            const mode = getTrackingMode(ex);
            const borderAccent =
              section === 'warmup'
                ? 'border-l-[#38BDF8]'
                : section === 'cooldown'
                  ? 'border-l-[#84CC16]/70'
                  : 'border-l-[#84CC16]';

            return (
              <div
                key={ex.id}
                className={`rounded-xl bg-[#1E1E24] border border-[#2A2A33] border-l-4 ${borderAccent} p-3 space-y-2`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-sm font-semibold text-[#F4F4F6]">{ex.exerciseName}</p>
                      {section !== 'main' && (
                        <Badge
                          tone={section === 'warmup' ? 'blue' : 'lime'}
                          className="text-[0.6875rem] px-1.5 py-0"
                        >
                          {WORKOUT_SECTION_LABELS[section]}
                        </Badge>
                      )}
                      {ex.tendonProtocol && (
                        <Badge
                          tone={TENDON_PROTOCOL_BADGE_TONES[ex.tendonProtocol]}
                          className="text-[0.6875rem] px-1.5 py-0"
                        >
                          {TENDON_PROTOCOL_SHORT_LABELS[ex.tendonProtocol]}
                        </Badge>
                      )}
                      {ex.tempo && (
                        <Badge tone="neutral" className="text-[0.6875rem] px-1.5 py-0">
                          Cad. {ex.tempo}
                        </Badge>
                      )}
                    </div>
                    <p className="text-[0.8125rem] text-[#9CA3AF]">{ex.equipment}</p>
                  </div>
                </div>
                {doneSets.length === 0 ? (
                  <p className="text-xs text-[#6B7280]">Nenhuma série marcada como concluída.</p>
                ) : (
                  <div className="space-y-1">
                    {doneSets.map((s, idx) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 text-xs text-[#D1D5DB] py-1 border-t border-[#272730]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[#9CA3AF] shrink-0">#{idx + 1}</span>
                          <span className="tabular-nums font-medium truncate">
                            {formatSetSummary(s, mode)}
                          </span>
                        </div>
                        <span className="text-right text-[#9CA3AF] shrink-0">
                          {s.intensity ?? '-'}
                          {s.rir !== null ? ` (RIR ${s.rir})` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
