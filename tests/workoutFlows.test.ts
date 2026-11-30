// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../src/db/database';
import { ensureInitialSeed, resetDatabase } from '../src/db/seed';
import { WorkoutsPage } from '../src/features/workouts/WorkoutsPage';
import { ActiveWorkoutView } from '../src/features/workouts/ActiveWorkoutView';
import { WorkoutHistoryList } from '../src/features/workouts/WorkoutHistoryList';
import { BackupRestorePanel } from '../src/features/settings/BackupRestorePanel';
import { exportBackup } from '../src/db/backup';

let host: HTMLDivElement;
let root: Root;
let prevActEnv: unknown;

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function setNativeInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function findButtonByText(container: ParentNode, text: string): HTMLButtonElement | undefined {
  return [...container.querySelectorAll('button')].find((b) =>
    b.textContent?.includes(text)
  );
}

beforeEach(async () => {
  prevActEnv = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await resetDatabase(db, true);
  await ensureInitialSeed(db);
});

afterEach(async () => {
  vi.useRealTimers();
  await act(async () => {
    root.unmount();
  });
  host.remove();
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', prevActEnv);
});

describe('Fluxos completos de UI: seções, início com/sem aquecimento, cronômetro, histórico e backup', () => {
  it(
    'permite editar seções da rotina, iniciar com ou sem aquecimento, rodar cronômetro regressivo, excluir warmups do total e visualizar histórico',
    { timeout: 15000 },
    async () => {
    const exercises = await db.exercises.toArray();
    let routines = await db.routines.toArray();
    let sessions = await db.workoutSessions.toArray();

    // 1. Renderizar WorkoutsPage e editar Treino A adicionando Bicicleta Ergométrica no Aquecimento e reordenando
    await act(async () => {
      root.render(
        createElement(WorkoutsPage, {
          routines,
          exercises,
          sessions,
          activeSession: undefined,
          onOpenActiveSession: vi.fn(),
        })
      );
    });

    expect(host.textContent).toContain('Aquecimento');
    expect(host.textContent).toContain('Treino Principal');
    expect(host.textContent).toContain('Volta à Calma');

    const editBtns = host.querySelectorAll('button[aria-label="Editar rotina"]');
    expect(editBtns.length).toBeGreaterThan(0);
    await act(async () => {
      (editBtns[0] as HTMLButtonElement).click();
    });

    // Modal aberto: clicar no primeiro botão "+ Adicionar" (seção Aquecimento)
    const addButtons = [...document.body.querySelectorAll('button')].filter((b) =>
      b.textContent?.trim() === 'Adicionar'
    );
    expect(addButtons.length).toBe(3);
    await act(async () => {
      addButtons[0].click();
    });

    // Selecionar "Bicicleta Ergométrica" no picker
    const bikeBtn = findButtonByText(document.body, 'Bicicleta Ergométrica');
    expect(bikeBtn).toBeDefined();
    await act(async () => {
      bikeBtn!.click();
    });

    // Mover o item recém-adicionado (último do Aquecimento) uma posição para cima
    const moveUpBtns = document.body.querySelectorAll('button[aria-label="Mover para cima"]');
    expect(moveUpBtns.length).toBeGreaterThan(1);
    await act(async () => {
      (moveUpBtns[3] as HTMLButtonElement).click();
    });

    const saveRoutineBtn = findButtonByText(document.body, 'Salvar Rotina');
    expect(saveRoutineBtn).toBeDefined();
    await act(async () => {
      saveRoutineBtn!.click();
    });
    await flushMicrotasks();

    const updatedRoutine = await db.routines.get('rt-treino-a');
    expect(updatedRoutine).toBeDefined();
    const warmupIds = updatedRoutine!.exercises
      .filter((e) => e.section === 'warmup')
      .map((e) => e.exerciseId);
    expect(warmupIds).toContain('ex-bicicleta-ergometrica');
    expect(warmupIds[2]).toBe('ex-bicicleta-ergometrica');

    // 2. Iniciar Treino A SEM aquecimento via StartWorkoutModal
    routines = await db.routines.toArray();
    await act(async () => {
      root.render(
        createElement(WorkoutsPage, {
          routines,
          exercises,
          sessions,
          activeSession: undefined,
          onOpenActiveSession: vi.fn(),
        })
      );
    });

    const startButtons = [...host.querySelectorAll('button')].filter((b) =>
      b.textContent?.includes('Iniciar esta Rotina')
    );
    await act(async () => {
      startButtons[0].click();
    });

    const warmupSwitch = document.body.querySelector(
      'button[role="switch"][aria-label="Incluir Aquecimento"]'
    ) as HTMLButtonElement | null;
    expect(warmupSwitch).not.toBeNull();
    expect(warmupSwitch!.getAttribute('aria-checked')).toBe('true');

    await act(async () => {
      warmupSwitch!.click();
    });
    expect(warmupSwitch!.getAttribute('aria-checked')).toBe('false');

    const startConfirmBtn = findButtonByText(document.body, 'Começar Treino');
    expect(startConfirmBtn).toBeDefined();
    await act(async () => {
      startConfirmBtn!.click();
    });
    await flushMicrotasks();

    sessions = await db.workoutSessions.toArray();
    const sessionWithoutWarmup = sessions.find((s) => s.status === 'active');
    expect(sessionWithoutWarmup).toBeDefined();
    expect(sessionWithoutWarmup!.exercises.some((e) => e.section === 'warmup')).toBe(false);
    expect(sessionWithoutWarmup!.exercises.some((e) => e.section === 'main')).toBe(true);
    expect(sessionWithoutWarmup!.exercises.some((e) => e.section === 'cooldown')).toBe(true);

    // Rotina salva permanece intacta com aquecimento
    const routineStillIntact = await db.routines.get('rt-treino-a');
    expect(routineStillIntact!.exercises.some((e) => e.section === 'warmup')).toBe(true);

    // Descartar sessão sem aquecimento e iniciar novamente COM aquecimento e volta à calma
    await db.workoutSessions.delete(sessionWithoutWarmup!.id);

    const onOpenActive = vi.fn();
    await act(async () => {
      root.render(
        createElement(WorkoutsPage, {
          routines,
          exercises,
          sessions: [],
          activeSession: undefined,
          onOpenActiveSession: onOpenActive,
        })
      );
    });

    await act(async () => {
      [...host.querySelectorAll('button')]
        .find((b) => b.textContent?.includes('Iniciar esta Rotina'))!
        .click();
    });
    await act(async () => {
      findButtonByText(document.body, 'Começar Treino')!.click();
    });
    await flushMicrotasks();
    expect(onOpenActive).toHaveBeenCalledTimes(1);

    let activeSession = (await db.workoutSessions.toArray()).find((s) => s.status === 'active')!;
    expect(activeSession.exercises.some((e) => e.section === 'warmup')).toBe(true);
    expect(activeSession.exercises.some((e) => e.section === 'cooldown')).toBe(true);

    // 3. Montar ActiveWorkoutView: testar cardio, cronômetro regressivo em série por tempo, e série principal
    // Faking apenas setInterval/clearInterval para não travar transações assíncronas do fake-indexeddb
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });

    const rerenderActive = async () => {
      const latest = (await db.workoutSessions.get(activeSession.id))!;
      activeSession = latest;
      await act(async () => {
        root.render(
          createElement(ActiveWorkoutView, {
            session: latest,
            exercises,
            completedSessions: [],
            onMinimize: vi.fn(),
            onFinished: vi.fn(),
          })
        );
      });
    };

    await rerenderActive();

    // Card 1 já vem expandido (ex-esteira-caminhada, cardio). Ajustar Min=6, km/h=5.5, Incl. %=2 e concluir
    const cardioInputs = host.querySelectorAll('input[type="number"]');
    expect(cardioInputs.length).toBeGreaterThanOrEqual(3);
    await act(async () => {
      setNativeInputValue(cardioInputs[0] as HTMLInputElement, '6');
    });
    await rerenderActive();
    await act(async () => {
      setNativeInputValue(host.querySelectorAll('input[type="number"]')[1] as HTMLInputElement, '5.5');
    });
    await rerenderActive();
    await act(async () => {
      setNativeInputValue(host.querySelectorAll('input[type="number"]')[2] as HTMLInputElement, '2');
    });
    await rerenderActive();
    await act(async () => {
      (host.querySelector('button[aria-label="Concluir série"]') as HTMLButtonElement).click();
    });
    await rerenderActive();

    // Expandir Alongamento de Peitoral na Parede (modo time) e iniciar cronômetro regressivo
    const stretchToggle = findButtonByText(host, 'Alongamento de Peitoral na Parede');
    expect(stretchToggle).toBeDefined();
    await act(async () => {
      stretchToggle!.click();
    });

    const playTimerBtn = host.querySelector(
      'button[aria-label="Iniciar cronômetro da série 1"]'
    ) as HTMLButtonElement | null;
    expect(playTimerBtn).not.toBeNull();
    await act(async () => {
      playTimerBtn!.click();
    });

    expect(host.textContent).toContain('Tempo da Série #1 · Alongamento de Peitoral na Parede');
    expect(host.textContent).toContain('00:30');

    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(host.textContent).toContain('00:27');

    const completeNowBtn = findButtonByText(host, 'Concluir Série');
    expect(completeNowBtn).toBeDefined();
    await act(async () => {
      completeNowBtn!.click();
    });
    await rerenderActive();

    // Expandir Supino Reto com Halteres (Treino Principal) e preencher 20kg × 10
    const benchToggle = findButtonByText(host, 'Supino Reto com Halteres');
    expect(benchToggle).toBeDefined();
    await act(async () => {
      benchToggle!.click();
    });

    const mainInputs = host.querySelectorAll('input[type="number"]');
    await act(async () => {
      setNativeInputValue(mainInputs[0] as HTMLInputElement, '20');
    });
    await rerenderActive();
    await act(async () => {
      setNativeInputValue(host.querySelectorAll('input[type="number"]')[1] as HTMLInputElement, '10');
    });
    await rerenderActive();
    await act(async () => {
      (host.querySelector('button[aria-label="Concluir série"]') as HTMLButtonElement).click();
    });
    await rerenderActive();

    // Verificar totais salvos (somente Treino Principal: 200kg, 10 reps, 1 série)
    expect(activeSession.totalVolumeKg).toBe(200);
    expect(activeSession.totalReps).toBe(10);
    expect(activeSession.totalSets).toBe(1);

    // Abrir Resumo do Treino e concluir
    await act(async () => {
      findButtonByText(host, 'Finalizar')!.click();
    });
    expect(document.body.textContent).toContain('Totais calculados apenas sobre o Treino Principal');
    expect(document.body.textContent).toContain('200 kg');

    await act(async () => {
      findButtonByText(document.body, 'Concluir Treino')!.click();
    });
    await flushMicrotasks();

    // 4. Verificar visualização no Histórico
    const completedSessions = (await db.workoutSessions.toArray()).filter(
      (s) => s.status === 'completed'
    );
    expect(completedSessions).toHaveLength(1);

    await act(async () => {
      root.render(createElement(WorkoutHistoryList, { sessions: completedSessions }));
    });
    await act(async () => {
      findButtonByText(host, 'Treino A')!.click();
    });

    expect(host.textContent).toContain('06:00 · 5.5 km/h · 2%');
    expect(host.textContent).toContain('20kg×10');
    expect(host.textContent).toContain('00:03');
  }
  );

  it('exporta e restaura backup JSON v2 pela interface de BackupRestorePanel', async () => {
    const createObjectURLMock = vi.fn(() => 'blob:mock-url');
    const revokeObjectURLMock = vi.fn();
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: createObjectURLMock,
      revokeObjectURL: revokeObjectURLMock,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      await act(async () => {
        root.render(
          createElement(BackupRestorePanel, {
            counts: {
              routines: 4,
              sessions: 0,
              exercises: 50,
              foods: 50,
              meals: 0,
              checkins: 0,
            },
          })
        );
      });

      await act(async () => {
        findButtonByText(host, 'Exportar Dados (.json)')!.click();
      });
      await flushMicrotasks();

      expect(createObjectURLMock).toHaveBeenCalledTimes(1);
      expect(host.textContent).toContain('Backup exportado:');

      // Testar importação via input file
      const exportedPayload = await exportBackup(db);
      expect(exportedPayload.schemaVersion).toBe(2);
      const file = new File([JSON.stringify(exportedPayload)], 'backup-v2.json', {
        type: 'application/json',
      });
      // jsdom File.text fallback if needed
      if (typeof file.text !== 'function') {
        Object.defineProperty(file, 'text', {
          value: async () => JSON.stringify(exportedPayload),
        });
      }

      const fileInput = host.querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(fileInput, 'files', {
        value: [file],
        configurable: true,
      });

      await act(async () => {
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await flushMicrotasks();

      const confirmBtn = findButtonByText(document.body, 'Confirmar Restauração');
      expect(confirmBtn).toBeDefined();
      await act(async () => {
        confirmBtn!.click();
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 60));
      });
      await flushMicrotasks();

      expect(host.textContent).toContain('Backup restaurado com sucesso!');
    } finally {
      clickSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
