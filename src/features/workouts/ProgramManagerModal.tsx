import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  Layers,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { db } from '../../db/database';
import {
  archiveProgram,
  deleteProgramPermanently,
  setActiveProgram,
  unarchiveProgram,
} from '../../db/programs';
import type { Routine, WorkoutProgram } from '../../db/types';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';

interface ProgramManagerModalProps {
  open: boolean;
  onClose: () => void;
  programs: WorkoutProgram[];
  routines: Routine[];
  viewingProgramId?: string | null;
  onSelectProgram: (programId: string) => void;
  onRequestCreate: () => void;
  onRequestEdit: (program: WorkoutProgram) => void;
  onRequestDuplicate: (program: WorkoutProgram) => void;
}

export function ProgramManagerModal({
  open,
  onClose,
  programs,
  routines,
  viewingProgramId,
  onSelectProgram,
  onRequestCreate,
  onRequestEdit,
  onRequestDuplicate,
}: ProgramManagerModalProps) {
  const [showArchived, setShowArchived] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkoutProgram | null>(null);

  const routineCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of routines) {
      if (!r.programId) continue;
      counts.set(r.programId, (counts.get(r.programId) ?? 0) + 1);
    }
    return counts;
  }, [routines]);

  const nonArchivedPrograms = useMemo(
    () =>
      programs
        .filter((p) => !p.isArchived)
        .sort((a, b) => {
          if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
          return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
        }),
    [programs]
  );

  const archivedPrograms = useMemo(
    () =>
      programs
        .filter((p) => p.isArchived)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id)),
    [programs]
  );

  async function runAction(programId: string, fn: () => Promise<void>) {
    setBusyId(programId);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    await runAction(targetId, async () => {
      await deleteProgramPermanently(db, targetId);
      setDeleteTarget(null);
    });
  }

  async function handleArchiveInsteadOfDelete() {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    await runAction(targetId, async () => {
      await archiveProgram(db, targetId);
      setDeleteTarget(null);
    });
  }

  function renderProgramRow(program: WorkoutProgram) {
    const count = routineCounts.get(program.id) ?? 0;
    const isViewing = viewingProgramId === program.id;
    const isBusy = busyId === program.id;

    return (
      <div
        key={program.id}
        className={`rounded-2xl border p-3.5 space-y-3 ${
          program.isActive && !program.isArchived
            ? 'bg-[#1A1C17] border-[#84CC16]/35'
            : 'bg-[#1E1E24] border-[#2C2C35]'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="text-sm font-bold text-[#F4F4F6] truncate">{program.name}</h3>
              {program.isActive && !program.isArchived && (
                <Badge tone="lime" className="text-[0.6875rem] px-1.5 py-0">
                  Ativo
                </Badge>
              )}
              {program.isArchived && (
                <Badge tone="orange" className="text-[0.6875rem] px-1.5 py-0">
                  Arquivado
                </Badge>
              )}
              {isViewing && (
                <Badge tone="blue" className="text-[0.6875rem] px-1.5 py-0">
                  Visualizando
                </Badge>
              )}
            </div>
            {program.description && (
              <p className="text-xs text-[#9CA3AF] leading-snug">{program.description}</p>
            )}
            <p className="text-[0.75rem] text-[#9CA3AF]">
              {count} {count === 1 ? 'rotina' : 'rotinas'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              onSelectProgram(program.id);
              onClose();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#16161A] border border-[#2C2C35] text-xs font-medium text-[#F4F4F6] hover:border-[#F97316]/50 disabled:opacity-50"
          >
            <Eye className="w-3.5 h-3.5" />
            Visualizar
          </button>

          {!program.isActive && !program.isArchived && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void runAction(program.id, () => setActiveProgram(db, program.id))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#84CC16] text-black text-xs font-bold hover:bg-lime-400 disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Ativar
            </button>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              onClose();
              onRequestEdit(program);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#16161A] border border-[#2C2C35] text-xs font-medium text-[#D1D5DB] hover:text-white disabled:opacity-50"
          >
            <Pencil className="w-3.5 h-3.5" />
            Editar
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              onClose();
              onRequestDuplicate(program);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#16161A] border border-[#2C2C35] text-xs font-medium text-[#D1D5DB] hover:text-white disabled:opacity-50"
          >
            <Copy className="w-3.5 h-3.5" />
            Duplicar
          </button>

          {!program.isArchived ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void runAction(program.id, () => archiveProgram(db, program.id))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#16161A] border border-[#2C2C35] text-xs font-medium text-[#F97316] hover:border-[#F97316]/50 disabled:opacity-50"
            >
              <Archive className="w-3.5 h-3.5" />
              Arquivar
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void runAction(program.id, () => unarchiveProgram(db, program.id))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#16161A] border border-[#2C2C35] text-xs font-medium text-[#84CC16] hover:border-[#84CC16]/50 disabled:opacity-50"
            >
              <ArchiveRestore className="w-3.5 h-3.5" />
              Desarquivar
            </button>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={() => setDeleteTarget(program)}
            aria-label={`Excluir definitivamente ${program.name}`}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-medium text-red-400/80 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-50 ml-auto"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Excluir
          </button>
        </div>
      </div>
    );
  }

  const deleteTargetRoutineCount = deleteTarget ? (routineCounts.get(deleteTarget.id) ?? 0) : 0;

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Gerenciar Programas"
        subtitle="Alterne o programa ativo, duplique fichas ou arquive blocos antigos"
        maxWidthClass="sm:max-w-lg"
        footer={
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestCreate();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#84CC16] text-black text-xs font-bold hover:bg-lime-400"
            >
              <Plus className="w-4 h-4" />
              Novo Programa
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-medium bg-[#1E1E24] text-[#F4F4F6] hover:bg-[#2A2A32]"
            >
              Fechar
            </button>
          </div>
        }
      >
        {programs.length === 0 ? (
          <EmptyState
            icon={<Layers className="w-6 h-6" />}
            title="Nenhum programa cadastrado"
            description="Crie um programa para agrupar suas rotinas e acompanhar sua rotação de treinos."
            action={
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestCreate();
                }}
                className="px-4 py-2 rounded-xl bg-[#84CC16] text-black text-xs font-bold"
              >
                Novo Programa
              </button>
            }
          />
        ) : (
          <div className="space-y-4">
            <div className="space-y-2.5">
              {nonArchivedPrograms.length === 0 ? (
                <p className="text-xs text-[#9CA3AF] text-center py-3">
                  Todos os programas estão arquivados. Desarquive um abaixo ou crie um novo.
                </p>
              ) : (
                nonArchivedPrograms.map(renderProgramRow)
              )}
            </div>

            {archivedPrograms.length > 0 && (
              <div className="border-t border-[#25252C] pt-3 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowArchived((v) => !v)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-xs font-semibold text-[#D1D5DB] hover:text-white"
                >
                  <span>Arquivados ({archivedPrograms.length})</span>
                  {showArchived ? (
                    <ChevronUp className="w-4 h-4 text-[#9CA3AF]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#9CA3AF]" />
                  )}
                </button>
                {showArchived && (
                  <div className="space-y-2.5">{archivedPrograms.map(renderProgramRow)}</div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => {
          if (busyId === null) setDeleteTarget(null);
        }}
        title="Excluir programa definitivamente?"
        maxWidthClass="sm:max-w-md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              disabled={busyId !== null}
              className="px-4 py-2.5 rounded-xl text-xs font-medium bg-[#1E1E24] text-[#F4F4F6] hover:bg-[#2A2A32] disabled:opacity-50"
            >
              Cancelar
            </button>
            {deleteTarget && !deleteTarget.isArchived && (
              <button
                type="button"
                onClick={() => void handleArchiveInsteadOfDelete()}
                disabled={busyId !== null}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#F97316] hover:bg-orange-400 text-black disabled:opacity-50"
              >
                Arquivar em vez de excluir
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleConfirmDelete()}
              disabled={busyId !== null}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-500 text-white disabled:opacity-50"
            >
              {busyId !== null ? 'Excluindo...' : 'Excluir definitivamente'}
            </button>
          </div>
        }
      >
        <div className="flex items-start gap-3">
          <div className="shrink-0 w-10 h-10 rounded-xl bg-red-500/15 text-red-400 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="text-sm text-[#D1D5DB] leading-relaxed space-y-2">
            <p>
              O programa <strong className="text-[#F4F4F6]">"{deleteTarget?.name}"</strong> e{' '}
              {deleteTargetRoutineCount === 1
                ? 'sua 1 rotina vinculada serão excluídos permanentemente'
                : `todas as suas ${deleteTargetRoutineCount} rotinas vinculadas serão excluídas permanentemente`}
              .
            </p>
            <p className="text-xs text-[#9CA3AF]">
              Seu histórico de treinos já concluídos (workoutSessions) permanecerá intacto. Se
              quiser apenas ocultar este programa mantendo as fichas para consulta futura, prefira
              arquivar.
            </p>
          </div>
        </div>
      </Modal>
    </>
  );
}
