import { useEffect, useMemo, useState } from 'react';
import { db } from '../../db/database';
import { createProgram, duplicateProgram, updateProgram } from '../../db/programs';
import type { WorkoutProgram } from '../../db/types';
import { Modal } from '../../components/ui/Modal';

interface ProgramFormModalProps {
  open: boolean;
  onClose: () => void;
  mode: 'create' | 'duplicate' | 'edit';
  programs: WorkoutProgram[];
  targetProgram?: WorkoutProgram | null;
  onSaved?: (programId: string) => void;
}

export function ProgramFormModal({
  open,
  onClose,
  mode,
  programs,
  targetProgram,
  onSaved,
}: ProgramFormModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sourceProgramId, setSourceProgramId] = useState('');
  const [setActive, setSetActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const orderedPrograms = useMemo(() => {
    const activeFirst = [...programs].sort((a, b) => {
      if (a.isArchived !== b.isArchived) return a.isArchived ? 1 : -1;
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
    });
    return activeFirst;
  }, [programs]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);

    if (mode === 'edit' && targetProgram) {
      setName(targetProgram.name);
      setDescription(targetProgram.description ?? '');
      setSourceProgramId('');
      setSetActive(false);
      return;
    }

    if (mode === 'duplicate' && targetProgram) {
      setName(`${targetProgram.name} (Cópia)`);
      setDescription(targetProgram.description ?? '');
      setSourceProgramId(targetProgram.id);
      setSetActive(true);
      return;
    }

    setName('');
    setDescription('');
    setSourceProgramId('');
    setSetActive(true);
  }, [open, mode, targetProgram]);

  const title =
    mode === 'edit'
      ? 'Editar Programa'
      : mode === 'duplicate'
        ? 'Duplicar Programa'
        : 'Novo Programa';

  const submitLabel =
    mode === 'edit'
      ? 'Salvar Alterações'
      : mode === 'duplicate'
        ? 'Duplicar Programa'
        : 'Criar Programa';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Informe um nome para o programa.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      let savedId: string;

      if (mode === 'edit') {
        if (!targetProgram) {
          throw new Error('Programa não encontrado para edição.');
        }
        await updateProgram(db, targetProgram.id, {
          name: cleanName,
          description,
        });
        savedId = targetProgram.id;
      } else if (mode === 'duplicate') {
        const chosenSource = sourceProgramId || targetProgram?.id;
        if (!chosenSource) {
          throw new Error('Selecione um programa de origem para duplicar.');
        }
        const res = await duplicateProgram(db, chosenSource, {
          name: cleanName,
          description,
          setActive,
        });
        savedId = res.program.id;
      } else if (sourceProgramId) {
        const res = await duplicateProgram(db, sourceProgramId, {
          name: cleanName,
          description,
          setActive,
        });
        savedId = res.program.id;
      } else {
        const created = await createProgram(db, {
          name: cleanName,
          description,
          setActive,
        });
        savedId = created.id;
      }

      onSaved?.(savedId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o programa.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      maxWidthClass="sm:max-w-md"
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2.5 rounded-xl text-sm bg-[#1E1E24] text-[#D1D5DB] hover:bg-[#272730] disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="program-form"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#84CC16] text-black hover:bg-lime-400 disabled:opacity-50"
          >
            {saving ? 'Salvando...' : submitLabel}
          </button>
        </div>
      }
    >
      <form id="program-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="program-name-input" className="block text-xs text-[#9CA3AF] mb-1">
            Nome do programa
          </label>
          <input
            id="program-name-input"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Bloco Hipertrofia A/B"
            className="w-full px-3 py-2.5 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-sm text-[#F4F4F6] placeholder-[#6B7280] focus:outline-none focus:border-[#F97316]"
          />
        </div>

        <div>
          <label htmlFor="program-desc-input" className="block text-xs text-[#9CA3AF] mb-1">
            Descrição (opcional)
          </label>
          <input
            id="program-desc-input"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ex: 4x na semana com foco em progressão controlada"
            className="w-full px-3 py-2.5 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-sm text-[#F4F4F6] placeholder-[#6B7280] focus:outline-none focus:border-[#F97316]"
          />
        </div>

        {mode === 'create' && (
          <div>
            <label htmlFor="program-copy-source" className="block text-xs text-[#9CA3AF] mb-1">
              Copiar rotinas de (opcional)
            </label>
            <select
              id="program-copy-source"
              value={sourceProgramId}
              onChange={(e) => setSourceProgramId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-sm text-[#F4F4F6] focus:outline-none focus:border-[#F97316]"
            >
              <option value="">Programa vazio</option>
              {orderedPrograms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.isArchived ? `${p.name} (Arquivado)` : p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {mode === 'duplicate' && (
          <div>
            <label htmlFor="program-dup-source" className="block text-xs text-[#9CA3AF] mb-1">
              Programa de origem
            </label>
            <select
              id="program-dup-source"
              value={sourceProgramId}
              onChange={(e) => setSourceProgramId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#1E1E24] border border-[#2C2C35] text-sm text-[#F4F4F6] focus:outline-none focus:border-[#F97316]"
            >
              {orderedPrograms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.isArchived ? `${p.name} (Arquivado)` : p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {mode !== 'edit' && (
          <label className="flex items-center gap-2.5 rounded-xl bg-[#1E1E24] border border-[#2C2C35] px-3 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={setActive}
              onChange={(e) => setSetActive(e.target.checked)}
              className="w-4 h-4 accent-[#84CC16] rounded"
            />
            <span className="text-xs font-medium text-[#F4F4F6]">
              Definir como programa ativo
            </span>
          </label>
        )}

        {error && (
          <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
