import type { GymLogDB } from './database';
import type { Routine, RoutineExercise, WorkoutProgram } from './types';

function compareProgramsAsc(a: WorkoutProgram, b: WorkoutProgram): number {
  return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

function compareRoutinesAsc(a: Routine, b: Routine): number {
  return a.order - b.order || a.id.localeCompare(b.id);
}

function normalizeDescription(description: string | undefined): string | undefined {
  const trimmed = description?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Ensures invariants (a), (b), and (c) across programs when archiving or deleting,
 * promoting the oldest non-archived program if none remains active.
 */
async function enforceProgramInvariants(
  db: GymLogDB,
  allPrograms: WorkoutProgram[],
  options: { promoteIfNoneActive: boolean; now: string }
): Promise<void> {
  const updates = new Map<string, WorkoutProgram>();
  const nonArchived = allPrograms.filter((p) => !p.isArchived).sort(compareProgramsAsc);

  for (const prog of allPrograms) {
    if (prog.isArchived && prog.isActive) {
      updates.set(prog.id, { ...prog, isActive: false, updatedAt: options.now });
    }
  }

  let activeSeen = false;
  for (const prog of nonArchived) {
    if (!prog.isActive) continue;
    if (!activeSeen) {
      activeSeen = true;
    } else {
      updates.set(prog.id, { ...prog, isActive: false, updatedAt: options.now });
    }
  }

  if (!activeSeen && options.promoteIfNoneActive && nonArchived.length > 0) {
    const first = nonArchived[0];
    updates.set(first.id, { ...first, isActive: true, updatedAt: options.now });
  }

  if (updates.size > 0) {
    await db.programs.bulkPut(Array.from(updates.values()));
  }
}

async function persistRoutineOrder(
  db: GymLogDB,
  orderedRoutines: Routine[],
  now: string
): Promise<void> {
  const toPut: Routine[] = [];
  for (let index = 0; index < orderedRoutines.length; index++) {
    const routine = orderedRoutines[index];
    if (routine.order !== index) {
      toPut.push({
        ...routine,
        order: index,
        updatedAt: now,
      });
    }
  }
  if (toPut.length > 0) {
    await db.routines.bulkPut(toPut);
  }
}

export function deepCloneRoutineExercises(exercises: RoutineExercise[]): RoutineExercise[] {
  return exercises.map((item) => ({ ...item }));
}

export async function createProgram(
  db: GymLogDB,
  input: { name: string; description?: string; setActive?: boolean }
): Promise<WorkoutProgram> {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Nome do programa é obrigatório.');
  }

  return db.transaction('rw', [db.programs], async () => {
    const existing = await db.programs.toArray();
    const now = new Date().toISOString();
    const hasActive = existing.some((p) => p.isActive && !p.isArchived);
    const shouldBeActive = input.setActive ?? !hasActive;

    const toUpdate: WorkoutProgram[] = [];
    for (const prog of existing) {
      if (shouldBeActive && prog.isActive) {
        toUpdate.push({ ...prog, isActive: false, updatedAt: now });
      } else if (prog.isArchived && prog.isActive) {
        toUpdate.push({ ...prog, isActive: false, updatedAt: now });
      }
    }

    const description = normalizeDescription(input.description);
    const created: WorkoutProgram = {
      id: `prog-${crypto.randomUUID()}`,
      name,
      ...(description !== undefined ? { description } : {}),
      isActive: shouldBeActive,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    };

    await db.programs.bulkPut([...toUpdate, created]);
    return created;
  });
}

export async function duplicateProgram(
  db: GymLogDB,
  sourceProgramId: string,
  input: { name: string; description?: string; setActive?: boolean }
): Promise<{ program: WorkoutProgram; routines: Routine[] }> {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Nome do programa é obrigatório.');
  }

  return db.transaction('rw', [db.programs, db.routines], async () => {
    const [allPrograms, sourceRoutines] = await Promise.all([
      db.programs.toArray(),
      db.routines.where('programId').equals(sourceProgramId).toArray(),
    ]);

    const sourceProgram = allPrograms.find((p) => p.id === sourceProgramId);
    if (!sourceProgram) {
      throw new Error(`Programa de origem não encontrado: ${sourceProgramId}`);
    }

    const now = new Date().toISOString();
    const hasActive = allPrograms.some((p) => p.isActive && !p.isArchived);
    const shouldBeActive = input.setActive ?? !hasActive;

    const toUpdate: WorkoutProgram[] = [];
    for (const prog of allPrograms) {
      if (shouldBeActive && prog.isActive) {
        toUpdate.push({ ...prog, isActive: false, updatedAt: now });
      } else if (prog.isArchived && prog.isActive) {
        toUpdate.push({ ...prog, isActive: false, updatedAt: now });
      }
    }

    const description =
      input.description !== undefined
        ? normalizeDescription(input.description)
        : sourceProgram.description;

    const newProgram: WorkoutProgram = {
      id: `prog-${crypto.randomUUID()}`,
      name,
      ...(description !== undefined ? { description } : {}),
      isActive: shouldBeActive,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    };

    const sortedSourceRoutines = [...sourceRoutines].sort(compareRoutinesAsc);
    const clonedRoutines: Routine[] = sortedSourceRoutines.map((rt, index) => ({
      ...rt,
      id: `rt-${crypto.randomUUID()}`,
      programId: newProgram.id,
      order: index,
      exercises: deepCloneRoutineExercises(rt.exercises),
      updatedAt: now,
    }));

    await db.programs.bulkPut([...toUpdate, newProgram]);
    if (clonedRoutines.length > 0) {
      await db.routines.bulkPut(clonedRoutines);
    }

    return { program: newProgram, routines: clonedRoutines };
  });
}

export async function updateProgram(
  db: GymLogDB,
  programId: string,
  patch: { name?: string; description?: string }
): Promise<void> {
  await db.transaction('rw', [db.programs], async () => {
    const existing = await db.programs.get(programId);
    if (!existing) {
      throw new Error(`Programa não encontrado: ${programId}`);
    }

    let nextName = existing.name;
    if (patch.name !== undefined) {
      const trimmed = patch.name.trim();
      if (!trimmed) {
        throw new Error('Nome do programa é obrigatório.');
      }
      nextName = trimmed;
    }

    const nextDescription =
      patch.description !== undefined
        ? normalizeDescription(patch.description)
        : existing.description;

    const updated: WorkoutProgram = {
      ...existing,
      name: nextName,
      updatedAt: new Date().toISOString(),
    };
    if (nextDescription !== undefined) {
      updated.description = nextDescription;
    } else {
      delete updated.description;
    }

    await db.programs.put(updated);
  });
}

export async function setActiveProgram(db: GymLogDB, programId: string): Promise<void> {
  await db.transaction('rw', [db.programs], async () => {
    const allPrograms = await db.programs.toArray();
    const target = allPrograms.find((p) => p.id === programId);
    if (!target) {
      throw new Error(`Programa não encontrado: ${programId}`);
    }

    const now = new Date().toISOString();
    const toPut: WorkoutProgram[] = [];

    for (const prog of allPrograms) {
      if (prog.id === programId) {
        if (!prog.isActive || prog.isArchived) {
          toPut.push({ ...prog, isActive: true, isArchived: false, updatedAt: now });
        }
      } else if (prog.isActive) {
        toPut.push({ ...prog, isActive: false, updatedAt: now });
      }
    }

    if (toPut.length > 0) {
      await db.programs.bulkPut(toPut);
    }
  });
}

export async function archiveProgram(db: GymLogDB, programId: string): Promise<void> {
  await db.transaction('rw', [db.programs], async () => {
    const allPrograms = await db.programs.toArray();
    const target = allPrograms.find((p) => p.id === programId);
    if (!target) {
      throw new Error(`Programa não encontrado: ${programId}`);
    }

    const now = new Date().toISOString();
    const wasActive = target.isActive;
    const archivedTarget: WorkoutProgram = {
      ...target,
      isArchived: true,
      isActive: false,
      updatedAt: now,
    };
    await db.programs.put(archivedTarget);

    const nextPrograms = allPrograms.map((p) => (p.id === programId ? archivedTarget : p));
    const hasRemainingActive = nextPrograms.some((p) => !p.isArchived && p.isActive);
    await enforceProgramInvariants(db, nextPrograms, {
      promoteIfNoneActive: wasActive || !hasRemainingActive,
      now,
    });
  });
}

export async function unarchiveProgram(db: GymLogDB, programId: string): Promise<void> {
  await db.transaction('rw', [db.programs], async () => {
    const allPrograms = await db.programs.toArray();
    const target = allPrograms.find((p) => p.id === programId);
    if (!target) {
      throw new Error(`Programa não encontrado: ${programId}`);
    }

    const now = new Date().toISOString();
    const hasOtherActive = allPrograms.some(
      (p) => p.id !== programId && !p.isArchived && p.isActive
    );

    const toPut: WorkoutProgram[] = [
      {
        ...target,
        isArchived: false,
        isActive: !hasOtherActive,
        updatedAt: now,
      },
    ];

    for (const prog of allPrograms) {
      if (prog.id !== programId && prog.isArchived && prog.isActive) {
        toPut.push({ ...prog, isActive: false, updatedAt: now });
      }
    }

    await db.programs.bulkPut(toPut);
  });
}

export async function deleteProgramPermanently(
  db: GymLogDB,
  programId: string
): Promise<void> {
  await db.transaction('rw', [db.programs, db.routines], async () => {
    const allPrograms = await db.programs.toArray();
    const target = allPrograms.find((p) => p.id === programId);

    await db.routines.where('programId').equals(programId).delete();
    if (!target) {
      return;
    }

    await db.programs.delete(programId);

    const now = new Date().toISOString();
    const remainingPrograms = allPrograms.filter((p) => p.id !== programId);
    const hasRemainingActive = remainingPrograms.some((p) => !p.isArchived && p.isActive);
    await enforceProgramInvariants(db, remainingPrograms, {
      promoteIfNoneActive: target.isActive || !hasRemainingActive,
      now,
    });
  });
}

export async function reorderProgramRoutines(
  db: GymLogDB,
  programId: string,
  orderedRoutineIds: string[]
): Promise<void> {
  await db.transaction('rw', [db.routines], async () => {
    const routines = (
      await db.routines.where('programId').equals(programId).toArray()
    ).sort(compareRoutinesAsc);
    if (routines.length === 0) return;

    const byId = new Map(routines.map((rt) => [rt.id, rt]));
    const seen = new Set<string>();
    const reordered: Routine[] = [];

    for (const id of orderedRoutineIds) {
      if (seen.has(id)) continue;
      const match = byId.get(id);
      if (match) {
        seen.add(id);
        reordered.push(match);
      }
    }

    for (const rt of routines) {
      if (!seen.has(rt.id)) {
        reordered.push(rt);
      }
    }

    await persistRoutineOrder(db, reordered, new Date().toISOString());
  });
}

export async function moveRoutineInProgram(
  db: GymLogDB,
  programId: string,
  routineId: string,
  direction: -1 | 1
): Promise<void> {
  await db.transaction('rw', [db.routines], async () => {
    const routines = (
      await db.routines.where('programId').equals(programId).toArray()
    ).sort(compareRoutinesAsc);
    const currentIndex = routines.findIndex((rt) => rt.id === routineId);
    if (currentIndex === -1) return;

    const targetIndex = currentIndex + direction;
    if (targetIndex < 0 || targetIndex >= routines.length) return;

    const reordered = [...routines];
    [reordered[currentIndex], reordered[targetIndex]] = [
      reordered[targetIndex],
      reordered[currentIndex],
    ];

    await persistRoutineOrder(db, reordered, new Date().toISOString());
  });
}
