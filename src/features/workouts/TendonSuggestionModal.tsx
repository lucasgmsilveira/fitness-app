import { useEffect, useMemo, useState } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import { db } from '../../db/database';
import {
  appendTendonSuggestionsToRoutine,
  TENDON_BLOCK_SUGGESTIONS,
  type TendonBlockKey,
  type TendonBlockSuggestion,
} from '../../db/seed';
import {
  TENDON_PROTOCOL_SHORT_LABELS,
  type Exercise,
  type Routine,
} from '../../db/types';
import { TENDON_PROTOCOL_BADGE_TONES } from '../../utils/workoutStats';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';

const BLOCK_KEYS: TendonBlockKey[] = ['A', 'B', 'C', 'D'];

const ROUTINE_NAME_FALLBACKS: Record<TendonBlockKey, RegExp> = {
  A: /treino\s*a\b|superiores\s*1/i,
  B: /treino\s*b\b|inferiores\s*1/i,
  C: /treino\s*c\b|superiores\s*2/i,
  D: /treino\s*d\b|inferiores\s*2/i,
};

export interface TendonSuggestionMatch {
  key: TendonBlockKey;
  suggestion: TendonBlockSuggestion;
  routine: Routine | null;
  addedCount: number;
}

export function getTendonSuggestionMatches(routines: Routine[]): TendonSuggestionMatch[] {
  const claimedIds = new Set<string>();

  return BLOCK_KEYS.map((key) => {
    const suggestion = TENDON_BLOCK_SUGGESTIONS[key];
    let matched = routines.find(
      (r) => r.id === suggestion.routineId && !claimedIds.has(r.id)
    );
    if (!matched) {
      const pattern = ROUTINE_NAME_FALLBACKS[key];
      matched = routines.find(
        (r) => !claimedIds.has(r.id) && pattern.test(r.name)
      );
    }
    if (matched) {
      claimedIds.add(matched.id);
    }

    const addedCount = matched
      ? appendTendonSuggestionsToRoutine(matched, suggestion.exercises).addedCount
      : 0;

    return {
      key,
      suggestion,
      routine: matched ?? null,
      addedCount,
    };
  });
}

interface TendonSuggestionModalProps {
  open: boolean;
  onClose: () => void;
  routines: Routine[];
  exercises: Exercise[];
}

export function TendonSuggestionModal({
  open,
  onClose,
  routines,
  exercises,
}: TendonSuggestionModalProps) {
  const matches = useMemo(() => getTendonSuggestionMatches(routines), [routines]);
  const exerciseMap = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );
  const [selectedKeys, setSelectedKeys] = useState<Set<TendonBlockKey>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const defaults = new Set<TendonBlockKey>();
    for (const m of matches) {
      if (m.routine && m.addedCount > 0) {
        defaults.add(m.key);
      }
    }
    setSelectedKeys(defaults);
  }, [open, matches]);

  function toggleKey(key: TendonBlockKey) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  const totalToAdd = matches.reduce(
    (sum, m) => (selectedKeys.has(m.key) && m.routine ? sum + m.addedCount : sum),
    0
  );

  async function handleApply() {
    const updatedRoutines: Routine[] = [];
    for (const m of matches) {
      if (!selectedKeys.has(m.key) || !m.routine || m.addedCount === 0) continue;
      const { routine: nextRoutine, addedCount } = appendTendonSuggestionsToRoutine(
        m.routine,
        m.suggestion.exercises
      );
      if (addedCount > 0) {
        updatedRoutines.push(nextRoutine);
      }
    }

    if (updatedRoutines.length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      await db.transaction('rw', db.routines, async () => {
        await db.routines.bulkPut(updatedRoutines);
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bloco Tendões (Opcional)"
      subtitle="Adiciona exercícios ao final do Treino Principal sem sobrescrever seus itens atuais"
      maxWidthClass="sm:max-w-xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm bg-[#1E1E24] text-[#D1D5DB] hover:bg-[#272730]"
          >
            Agora não
          </button>
          <button
            type="button"
            disabled={saving || totalToAdd === 0}
            onClick={() => void handleApply()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold bg-[#84CC16] text-black hover:bg-lime-400 disabled:opacity-40"
          >
            <Check className="w-4 h-4" />
            {saving ? 'Adicionando...' : 'Adicionar às rotinas selecionadas'}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="rounded-xl bg-[#101014] border border-[#25252C] p-3 flex items-start gap-2.5 text-xs text-[#D1D5DB]">
          <ShieldCheck className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Sugestões progressivas para fortalecimento tendíneo (isometria, excêntrico e HSR),
            com baixo estresse lombar. Apenas itens ausentes serão incluídos.
          </p>
        </div>

        <div className="space-y-2.5">
          {matches.map(({ key, suggestion, routine, addedCount }) => {
            const canSelect = Boolean(routine && addedCount > 0);
            const checked = canSelect && selectedKeys.has(key);
            const existingIds = new Set(
              routine?.exercises.map((item) => item.exerciseId) ?? []
            );

            return (
              <div
                key={key}
                className={`rounded-2xl border p-3.5 space-y-2.5 transition-colors ${
                  checked
                    ? 'bg-[#1E1E24] border-[#84CC16]/50'
                    : 'bg-[#141418] border-[#25252C]'
                }`}
              >
                <label
                  className={`flex items-start gap-3 ${
                    canSelect ? 'cursor-pointer' : 'opacity-70'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!canSelect}
                    onChange={() => toggleKey(key)}
                    className="mt-1 h-4 w-4 rounded accent-[#84CC16]"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-[#F4F4F6]">
                        {routine ? routine.name : suggestion.label}
                      </p>
                      {!routine ? (
                        <Badge tone="neutral" className="text-[0.6875rem] px-1.5 py-0">
                          Rotina ausente
                        </Badge>
                      ) : addedCount === 0 ? (
                        <Badge tone="lime" className="text-[0.6875rem] px-1.5 py-0">
                          Já incluído
                        </Badge>
                      ) : (
                        <Badge tone="blue" className="text-[0.6875rem] px-1.5 py-0">
                          +{addedCount} {addedCount === 1 ? 'novo' : 'novos'}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-[#9CA3AF]">{suggestion.description}</p>
                  </div>
                </label>

                <div className="pl-7 space-y-1">
                  {suggestion.exercises.map((item) => {
                    const meta = exerciseMap.get(item.exerciseId);
                    const alreadyPresent = existingIds.has(item.exerciseId);
                    const prescription =
                      item.trackingMode === 'time'
                        ? `${item.targetSets}×${item.targetDurationSec ?? 45}s`
                        : `${item.targetSets}×${item.targetReps}${
                            item.tempo ? ` · Cad. ${item.tempo}` : ''
                          }`;

                    return (
                      <div
                        key={item.exerciseId}
                        className="flex items-center justify-between gap-2 text-xs py-1 border-t border-[#22222A]"
                      >
                        <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`truncate ${
                              alreadyPresent
                                ? 'text-[#6B7280] line-through'
                                : 'text-[#E5E7EB]'
                            }`}
                          >
                            {meta?.name ?? item.exerciseId}
                          </span>
                          {meta?.tendonProtocol && (
                            <Badge
                              tone={TENDON_PROTOCOL_BADGE_TONES[meta.tendonProtocol]}
                              className="text-[0.65rem] px-1.5 py-0"
                            >
                              {TENDON_PROTOCOL_SHORT_LABELS[meta.tendonProtocol]}
                            </Badge>
                          )}
                        </div>
                        <span className="text-[#9CA3AF] shrink-0 tabular-nums">
                          {alreadyPresent ? 'já na ficha' : prescription}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
