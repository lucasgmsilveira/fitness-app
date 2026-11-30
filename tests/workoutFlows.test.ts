// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dexie, { type Table } from 'dexie';
import { App } from '../src/App';
import { db } from '../src/db/database';
import { ensureInitialSeed, resetDatabase } from '../src/db/seed';
import { DEFAULT_PROGRAM_ID } from '../src/db/types';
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
      expect(exportedPayload.schemaVersion).toBe(3);
      const file = new File([JSON.stringify(exportedPayload)], 'backup-v3.json', {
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

  it(
    'cria rotina com isometria 5x45s e exercício HSR com cadência 3-0-3, executa cronômetro, exibe cadência/histórico e aplica sugestão opcional sem sobrescrever',
    { timeout: 15000 },
    async () => {
      const exercises = await db.exercises.toArray();
      let routines = await db.routines.toArray();
      let sessions = await db.workoutSessions.toArray();

      // 1. Renderizar WorkoutsPage e testar modal opcional do Bloco Tendões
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
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });
      await flushMicrotasks();

      expect(host.textContent).toContain('Bloco Tendões (opcional)');
      await act(async () => {
        findButtonByText(host, 'Revisar sugestão')!.click();
      });
      expect(document.body.textContent).toContain('Adicionar às rotinas selecionadas');
      await act(async () => {
        findButtonByText(document.body, 'Adicionar às rotinas selecionadas')!.click();
      });
      await flushMicrotasks();

      const updatedRoutineA = await db.routines.get('rt-treino-a');
      expect(
        updatedRoutineA!.exercises.some((e) => e.exerciseId === 'ex-rotacao-externa-isometrica')
      ).toBe(true);
      expect(
        updatedRoutineA!.exercises.some((e) => e.exerciseId === 'ex-supino-halter')
      ).toBe(true);

      // 2. Criar rotina personalizada com isometria 5x45s e Cadeira Flexora Sentado HSR (cadência 3-0-3)
      await act(async () => {
        findButtonByText(host, 'Nova Rotina')!.click();
      });

      const routineNameInput = document.body.querySelector(
        'input[placeholder*="Treino A"]'
      ) as HTMLInputElement;
      expect(routineNameInput).not.toBeNull();
      await act(async () => {
        setNativeInputValue(routineNameInput, 'Rotina Tendões Teste');
      });

      const addButtons = [...document.body.querySelectorAll('button')].filter(
        (b) => b.textContent?.trim() === 'Adicionar'
      );
      // Bloco Treino Principal é o índice 1
      await act(async () => {
        addButtons[1].click();
      });
      await act(async () => {
        findButtonByText(document.body, 'Agachamento Isométrico na Parede (Wall Sit)')!.click();
      });

      // Adicionar segundo exercício no Treino Principal
      const addButtons2 = [...document.body.querySelectorAll('button')].filter(
        (b) => b.textContent?.trim() === 'Adicionar'
      );
      await act(async () => {
        addButtons2[1].click();
      });
      await act(async () => {
        findButtonByText(document.body, 'Cadeira Flexora Sentado HSR')!.click();
      });

      await act(async () => {
        findButtonByText(document.body, 'Salvar Rotina')!.click();
      });
      await flushMicrotasks();

      routines = await db.routines.toArray();
      const customRoutine = routines.find((r) => r.name === 'Rotina Tendões Teste')!;
      expect(customRoutine).toBeDefined();
      expect(customRoutine.exercises[0]).toMatchObject({
        exerciseId: 'ex-wall-sit-isometrico',
        trackingMode: 'time',
        targetSets: 5,
        targetDurationSec: 45,
      });
      expect(customRoutine.exercises[1]).toMatchObject({
        exerciseId: 'ex-flexora-sentado-hsr',
        trackingMode: 'reps',
        tempo: '3-0-3',
      });

      // 3. Iniciar a rotina criada e validar cronômetro de 45s + cadência exibida no treino ativo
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
        startButtons[startButtons.length - 1].click();
      });
      await flushMicrotasks();

      let activeSession = (await db.workoutSessions.toArray()).find(
        (s) => s.status === 'active'
      )!;
      expect(activeSession).toBeDefined();

      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      const rerenderActive = async () => {
        activeSession = (await db.workoutSessions.get(activeSession.id))!;
        await act(async () => {
          root.render(
            createElement(ActiveWorkoutView, {
              session: activeSession,
              exercises,
              completedSessions: [],
              onMinimize: vi.fn(),
              onFinished: vi.fn(),
            })
          );
        });
      };

      await rerenderActive();

      expect(host.textContent).toContain('Alvo: 5 × 45s');
      expect(host.textContent).toContain('Cad. 3-0-3');

      // Preencher carga opcional de 10kg na 1ª série isométrica e iniciar cronômetro de 45s
      const weightInputIso = host.querySelector('input[type="number"]') as HTMLInputElement;
      await act(async () => {
        setNativeInputValue(weightInputIso, '10');
      });
      await rerenderActive();

      await act(async () => {
        (
          host.querySelector(
            'button[aria-label="Iniciar cronômetro da série 1"]'
          ) as HTMLButtonElement
        ).click();
      });
      expect(host.textContent).toContain('00:45');
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      expect(host.textContent).toContain('00:40');

      await act(async () => {
        findButtonByText(host, 'Concluir Série')!.click();
      });
      await rerenderActive();

      // Expandir Cadeira Flexora Sentado HSR, validar cadência exibida e concluir 40kg x 12
      await act(async () => {
        findButtonByText(host, 'Cadeira Flexora Sentado HSR')!.click();
      });
      expect(host.textContent).toContain('Cadência 3-0-3');
      expect(host.textContent).toContain('3s subir · 0s pausa · 3s descer');

      const hsrInputs = host.querySelectorAll('input[type="number"]');
      await act(async () => {
        setNativeInputValue(hsrInputs[0] as HTMLInputElement, '40');
      });
      await rerenderActive();
      await act(async () => {
        setNativeInputValue(host.querySelectorAll('input[type="number"]')[1] as HTMLInputElement, '12');
      });
      await rerenderActive();

      const checkButtons = host.querySelectorAll('button[aria-label="Concluir série"]');
      await act(async () => {
        (checkButtons[0] as HTMLButtonElement).click();
      });
      await rerenderActive();

      // Volume conta apenas o exercício dinâmico (40*12 = 480kg), ignorando isometria
      expect(activeSession.totalVolumeKg).toBe(480);
      expect(activeSession.totalReps).toBe(12);
      expect(activeSession.totalSets).toBe(2);

      // Finalizar e verificar histórico
      await act(async () => {
        findButtonByText(host, 'Finalizar')!.click();
      });
      expect(document.body.textContent).toContain('Tempo sob tensão (Principal)');
      await act(async () => {
        findButtonByText(document.body, 'Concluir Treino')!.click();
      });
      await flushMicrotasks();

      const completedSessions = (await db.workoutSessions.toArray()).filter(
        (s) => s.status === 'completed'
      );
      await act(async () => {
        root.render(createElement(WorkoutHistoryList, { sessions: completedSessions }));
      });
      await act(async () => {
        findButtonByText(host, 'Rotina Tendões Teste')!.click();
      });

      expect(host.textContent).toContain('Tempo sob tensão (Principal):');
      expect(host.textContent).toContain('10kg · 00:05');
      expect(host.textContent).toContain('Cad. 3-0-3');
      expect(host.textContent).toContain('40kg×12');
    }
  );

  it(
    'gerencia programas na UI: vê Programa ABCD ativo, duplica em cópia profunda, edita e reordena no novo, volta ao ABCD intacto, sugere próximo treino, arquiva/desarquiva e exporta/restaura backup',
    { timeout: 15000 },
    async () => {
      const { parseAndValidateBackup, restoreBackup } = await import('../src/db/backup');
      const exercises = await db.exercises.toArray();
      let programs = await db.programs.toArray();
      let routines = await db.routines.toArray();
      let sessions = await db.workoutSessions.toArray();

      const renderWorkouts = async () => {
        programs = await db.programs.toArray();
        routines = await db.routines.toArray();
        sessions = await db.workoutSessions.toArray();
        await act(async () => {
          root.render(
            createElement(WorkoutsPage, {
              programs,
              routines,
              exercises,
              sessions,
              activeSession: undefined,
              onOpenActiveSession: vi.fn(),
            })
          );
        });
      };

      await renderWorkouts();

      // 1. Programa ABCD deve estar ativo e sugerindo o primeiro treino da rotação
      expect(host.textContent).toContain('Programa ABCD');
      expect(host.textContent).toContain('Programa Ativo');
      expect(host.textContent).toContain('Próximo treino sugerido');
      expect(host.textContent).toContain('Treino A — Superiores 1');

      // 2. Duplicar Programa ABCD via botão "Duplicar" do card do programa
      const duplicateProgBtn = [...host.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === 'Duplicar'
      );
      expect(duplicateProgBtn).toBeDefined();
      await act(async () => {
        duplicateProgBtn!.click();
      });

      const nameInput = document.body.querySelector('#program-name-input') as HTMLInputElement;
      expect(nameInput).not.toBeNull();
      await act(async () => {
        setNativeInputValue(nameInput, 'Mesociclo B');
      });

      const submitDupBtn = [...document.body.querySelectorAll('button')].find(
        (b) => b.getAttribute('form') === 'program-form'
      ) as HTMLButtonElement | undefined;
      expect(submitDupBtn).toBeDefined();
      await act(async () => {
        submitDupBtn!.click();
      });
      await flushMicrotasks();

      await renderWorkouts();
      expect(host.textContent).toContain('Mesociclo B');
      expect(host.textContent).toContain('Programa Ativo');

      // 3. Editar primeira rotina no programa novo e reordenar a 2ª rotina para cima
      const editRoutineBtns = host.querySelectorAll('button[aria-label="Editar rotina"]');
      expect(editRoutineBtns.length).toBe(4);
      await act(async () => {
        (editRoutineBtns[0] as HTMLButtonElement).click();
      });

      const routineNameInput = document.body.querySelector(
        'input[placeholder*="Treino A"]'
      ) as HTMLInputElement;
      await act(async () => {
        setNativeInputValue(routineNameInput, 'Treino A1 — Mesociclo B');
      });
      await act(async () => {
        findButtonByText(document.body, 'Salvar Rotina')!.click();
      });
      await flushMicrotasks();

      await renderWorkouts();
      expect(host.textContent).toContain('Treino A1 — Mesociclo B');

      const moveRoutineUpBtns = host.querySelectorAll('button[aria-label="Mover rotina para cima"]');
      expect(moveRoutineUpBtns.length).toBe(4);
      await act(async () => {
        (moveRoutineUpBtns[1] as HTMLButtonElement).click();
      });
      await flushMicrotasks();
      await renderWorkouts();

      const mesoProgram = (await db.programs.toArray()).find((p) => p.name === 'Mesociclo B')!;
      const mesoRoutines = (await db.routines.where('programId').equals(mesoProgram.id).toArray()).sort(
        (a, b) => a.order - b.order
      );
      expect(mesoRoutines[0].name).toBe('Treino B — Inferiores 1 + Braços');
      expect(mesoRoutines[1].name).toBe('Treino A1 — Mesociclo B');

      // 4. Voltar ao Programa ABCD pelo seletor e confirmar que continua intacto
      const programSelect = host.querySelector('select[aria-label="Selecionar programa"]') as HTMLSelectElement;
      expect(programSelect).not.toBeNull();
      await act(async () => {
        programSelect.value = 'prog-abcd';
        programSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await renderWorkouts();

      expect(host.textContent).toContain('Treino A — Superiores 1');
      expect(host.textContent).not.toContain('Treino A1 — Mesociclo B');
      expect(host.textContent).toContain('Tornar Programa Ativo');

      // Reativar Programa ABCD e registrar sessão concluída de Treino A para verificar sugestão -> Treino B
      await act(async () => {
        findButtonByText(host, 'Tornar Programa Ativo')!.click();
      });
      await flushMicrotasks();

      await db.workoutSessions.put({
        id: 'ws-rot-a',
        programId: 'prog-abcd',
        programName: 'Programa ABCD',
        routineId: 'rt-treino-a',
        routineName: 'Treino A — Superiores 1',
        status: 'completed',
        date: '2026-11-30',
        startedAt: '2026-11-30T09:00:00.000Z',
        finishedAt: '2026-11-30T10:00:00.000Z',
        durationSec: 3600,
        exercises: [],
        totalVolumeKg: 500,
        totalReps: 30,
        totalSets: 3,
        lumbarScore: 0,
      });
      await renderWorkouts();
      expect(host.textContent).toContain('Próximo treino sugerido');
      expect(host.textContent).toContain('Treino B — Inferiores 1 + Braços');
      expect(host.textContent).toContain('Último concluído: Treino A — Superiores 1');

      // 5. Arquivar e desarquivar Mesociclo B pelo seletor/botão Arquivar
      const selectAfterReactivate = host.querySelector(
        'select[aria-label="Selecionar programa"]'
      ) as HTMLSelectElement;
      await act(async () => {
        selectAfterReactivate.value = mesoProgram.id;
        selectAfterReactivate.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await renderWorkouts();

      const archiveBtn = [...host.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === 'Arquivar'
      );
      expect(archiveBtn).toBeDefined();
      await act(async () => {
        archiveBtn!.click();
      });
      await flushMicrotasks();
      await renderWorkouts();

      expect((await db.programs.get(mesoProgram.id))?.isArchived).toBe(true);
      expect(host.textContent).toContain('Arquivado');

      const unarchiveBtn = [...host.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === 'Desarquivar'
      );
      expect(unarchiveBtn).toBeDefined();
      await act(async () => {
        unarchiveBtn!.click();
      });
      await flushMicrotasks();
      expect((await db.programs.get(mesoProgram.id))?.isArchived).toBe(false);

      // 6. Exportar e restaurar backup preservando ambos os programas e suas rotinas distintas
      const exported = await exportBackup(db);
      expect(exported.schemaVersion).toBe(3);
      const parsed = parseAndValidateBackup(JSON.stringify(exported));
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;

      await db.programs.clear();
      await db.routines.clear();
      await restoreBackup(db, parsed.payload);

      const restoredPrograms = await db.programs.toArray();
      expect(restoredPrograms).toHaveLength(2);
      const restoredAbcd = restoredPrograms.find((p) => p.id === 'prog-abcd');
      const restoredMeso = restoredPrograms.find((p) => p.name === 'Mesociclo B');
      expect(restoredAbcd?.isActive).toBe(true);
      expect(restoredMeso?.isActive).toBe(false);

      const restoredAbcdRoutines = await db.routines.where('programId').equals('prog-abcd').toArray();
      const restoredMesoRoutines = await db.routines.where('programId').equals(mesoProgram.id).toArray();
      expect(restoredAbcdRoutines).toHaveLength(4);
      expect(restoredMesoRoutines).toHaveLength(4);
      expect(restoredAbcdRoutines.some((r) => r.name === 'Treino A — Superiores 1')).toBe(true);
      expect(restoredMesoRoutines.some((r) => r.name === 'Treino A1 — Mesociclo B')).toBe(true);
    }
  );

  it('salva rotina a partir de ActiveWorkoutView vinculada ao programa (sem deixar órfã)', async () => {
    const exercises = await db.exercises.toArray();
    const session = {
      id: 'ws-save-routine',
      programId: DEFAULT_PROGRAM_ID,
      programName: 'Programa ABCD',
      routineId: 'rt-treino-a',
      routineName: 'Treino A — Superiores 1',
      status: 'active' as const,
      date: '2026-11-30',
      startedAt: '2026-11-30T10:00:00.000Z',
      durationSec: 600,
      totalVolumeKg: 200,
      totalReps: 10,
      totalSets: 1,
      lumbarScore: null,
      exercises: [
        {
          id: 'we-save-1',
          exerciseId: 'ex-supino-halter',
          exerciseName: 'Supino Reto com Halteres',
          equipment: 'Halteres',
          section: 'main' as const,
          trackingMode: 'reps' as const,
          restSec: 90,
          sets: [
            {
              id: 's-save-1',
              weightKg: 20,
              reps: 10,
              intensity: 'M' as const,
              rir: 2,
              completed: true,
            },
          ],
        },
      ],
    };
    await db.workoutSessions.put(session);

    await act(async () => {
      root.render(
        createElement(ActiveWorkoutView, {
          session,
          exercises,
          completedSessions: [],
          onMinimize: vi.fn(),
          onFinished: vi.fn(),
        })
      );
    });

    await act(async () => {
      findButtonByText(host, 'Finalizar')!.click();
    });
    const saveAsRoutineBtn = findButtonByText(document.body, 'Salvar Rotina');
    expect(saveAsRoutineBtn).toBeDefined();
    await act(async () => {
      saveAsRoutineBtn!.click();
    });
    await flushMicrotasks();

    const saved = (await db.routines.toArray()).find(
      (r) => r.name === 'Treino A — Superiores 1 (Cópia)'
    );
    expect(saved).toBeDefined();
    expect(saved?.programId).toBe(DEFAULT_PROGRAM_ID);
    expect(saved?.order).toBe(4);
  });

  it(
    'simulação E2E completa via <App />: abre com dados legados v2 -> migra para Programa ABCD ativo -> duplica -> edita novo -> volta ao ABCD intacto -> exporta e importa backup',
    { timeout: 20000 },
    async () => {
      class LegacyV2AppDB extends Dexie {
        exercises!: Table<Record<string, unknown>, string>;
        routines!: Table<Record<string, unknown>, string>;
        workoutSessions!: Table<Record<string, unknown>, string>;
        foods!: Table<Record<string, unknown>, string>;
        mealEntries!: Table<Record<string, unknown>, string>;
        nutritionGoals!: Table<Record<string, unknown>, string>;
        dailyCheckins!: Table<Record<string, unknown>, string>;
        appMeta!: Table<Record<string, unknown>, string>;

        constructor(name: string) {
          super(name);
          this.version(1).stores({
            exercises: 'id, name, muscleGroup',
            routines: 'id, order, name',
            workoutSessions: 'id, status, date, startedAt, routineId',
            foods: 'id, name',
            mealEntries: 'id, date, mealType, [date+mealType]',
            nutritionGoals: 'id',
            dailyCheckins: 'date',
            appMeta: 'key',
          });
          this.version(2).stores({});
        }
      }

      let capturedBlob: Blob | null = null;
      const createObjectURLMock = vi.fn((blob: Blob) => {
        capturedBlob = blob;
        return 'blob:e2e-backup';
      });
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
        // 1. Preparar banco legado v2 no mesmo nome 'GymLogDB'
        db.close();
        await db.delete();

        const legacyDb = new LegacyV2AppDB('GymLogDB');
        await legacyDb.open();
        await legacyDb.appMeta.bulkPut([
          { key: 'seeded', value: 'true' },
          { key: 'seedVersion', value: '8' },
        ]);
        await legacyDb.routines.bulkPut([
          {
            id: 'rt-treino-a',
            name: 'Treino A — Superiores 1',
            order: 0,
            updatedAt: '2026-11-30T10:00:00.000Z',
            exercises: [
              {
                exerciseId: 'ex-supino-halter',
                section: 'main',
                trackingMode: 'reps',
                targetSets: 3,
                targetReps: '8-12',
                restSec: 90,
              },
            ],
          },
          {
            id: 'rt-treino-b',
            name: 'Treino B — Inferiores 1 + Braços',
            order: 1,
            updatedAt: '2026-11-30T10:00:00.000Z',
            exercises: [
              {
                exerciseId: 'ex-leg-press',
                section: 'main',
                trackingMode: 'reps',
                targetSets: 3,
                targetReps: '10-12',
                restSec: 120,
              },
            ],
          },
        ]);
        await legacyDb.workoutSessions.put({
          id: 'ws-legacy-e2e',
          routineId: 'rt-treino-a',
          routineName: 'Treino A — Superiores 1',
          status: 'completed',
          date: '2026-11-29',
          startedAt: '2026-11-29T10:00:00.000Z',
          finishedAt: '2026-11-29T10:45:00.000Z',
          durationSec: 2700,
          exercises: [],
          totalVolumeKg: 500,
          totalReps: 30,
          totalSets: 3,
          lumbarScore: 0,
        });
        legacyDb.close();

        // 2. Abrir o App (dispara Dexie v2 -> v3 + ensureInitialSeed v8 -> v9)
        await db.open();
        await act(async () => {
          root.render(createElement(App));
        });
        await act(async () => {
          await new Promise((r) => setTimeout(r, 120));
        });
        await flushMicrotasks();

        // Ir para aba Treinos
        await act(async () => {
          findButtonByText(host, 'Treinos')!.click();
        });
        await act(async () => {
          await new Promise((r) => setTimeout(r, 60));
        });
        await flushMicrotasks();

        expect(host.textContent).toContain('Programa ABCD');
        expect(host.textContent).toContain('Programa Ativo');
        expect(host.textContent).toContain('Próximo treino sugerido');
        expect(host.textContent).toContain('Treino B — Inferiores 1 + Braços');

        // 3. Criar programa novo duplicando Programa ABCD
        const dupBtn = [...host.querySelectorAll('button')].find(
          (b) => b.textContent?.trim() === 'Duplicar'
        );
        expect(dupBtn).toBeDefined();
        await act(async () => {
          dupBtn!.click();
        });

        const progNameInput = document.body.querySelector('#program-name-input') as HTMLInputElement;
        await act(async () => {
          setNativeInputValue(progNameInput, 'Mesociclo E2E');
        });
        const submitDupBtn = [...document.body.querySelectorAll('button')].find(
          (b) => b.getAttribute('form') === 'program-form'
        ) as HTMLButtonElement;
        await act(async () => {
          submitDupBtn.click();
        });
        await act(async () => {
          await new Promise((r) => setTimeout(r, 80));
        });
        await flushMicrotasks();

        expect(host.textContent).toContain('Mesociclo E2E');

        // Editar primeira rotina no programa novo
        const editBtns = host.querySelectorAll('button[aria-label="Editar rotina"]');
        await act(async () => {
          (editBtns[0] as HTMLButtonElement).click();
        });
        const rtNameInput = document.body.querySelector(
          'input[placeholder*="Treino A"]'
        ) as HTMLInputElement;
        await act(async () => {
          setNativeInputValue(rtNameInput, 'Treino A — Mesociclo E2E');
        });
        await act(async () => {
          findButtonByText(document.body, 'Salvar Rotina')!.click();
        });
        await act(async () => {
          await new Promise((r) => setTimeout(r, 80));
        });
        await flushMicrotasks();

        expect(host.textContent).toContain('Treino A — Mesociclo E2E');

        // 4. Voltar para Programa ABCD e confirmar que continua intacto
        const selectProg = host.querySelector(
          'select[aria-label="Selecionar programa"]'
        ) as HTMLSelectElement;
        await act(async () => {
          selectProg.value = DEFAULT_PROGRAM_ID;
          selectProg.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await flushMicrotasks();

        expect(host.textContent).toContain('Treino A — Superiores 1');
        expect(host.textContent).not.toContain('Treino A — Mesociclo E2E');

        // 5. Ir em Ajustes, exportar backup JSON e importar novamente
        await act(async () => {
          findButtonByText(host, 'Ajustes')!.click();
        });
        await flushMicrotasks();

        await act(async () => {
          findButtonByText(host, 'Exportar Dados (.json)')!.click();
        });
        await act(async () => {
          await new Promise((r) => setTimeout(r, 60));
        });
        await flushMicrotasks();

        expect(host.textContent).toContain('Backup exportado:');
        expect(capturedBlob).not.toBeNull();

        const exportedText = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsText(capturedBlob!);
        });

        const backupFile = new File([exportedText], 'gymlog-e2e-backup.json', {
          type: 'application/json',
        });
        if (typeof backupFile.text !== 'function') {
          Object.defineProperty(backupFile, 'text', { value: async () => exportedText });
        }

        const fileInput = host.querySelector('input[type="file"]') as HTMLInputElement;
        Object.defineProperty(fileInput, 'files', {
          value: [backupFile],
          configurable: true,
        });
        await act(async () => {
          fileInput.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await act(async () => {
          await new Promise((r) => setTimeout(r, 60));
        });
        await flushMicrotasks();

        expect(document.body.textContent).toContain('2 programas');
        await act(async () => {
          findButtonByText(document.body, 'Confirmar Restauração')!.click();
        });
        await act(async () => {
          await new Promise((r) => setTimeout(r, 100));
        });
        await flushMicrotasks();

        expect(host.textContent).toContain('Backup restaurado com sucesso!');

        // Voltar para Treinos e confirmar os dois programas intactos após restore
        await act(async () => {
          findButtonByText(host, 'Treinos')!.click();
        });
        await act(async () => {
          await new Promise((r) => setTimeout(r, 80));
        });
        await flushMicrotasks();

        expect(host.textContent).toContain('Mesociclo E2E');
        expect(host.textContent).toContain('Treino A — Mesociclo E2E');
        const restoredSelect = host.querySelector(
          'select[aria-label="Selecionar programa"]'
        ) as HTMLSelectElement;
        expect([...restoredSelect.options].some((o) => o.textContent?.includes('Programa ABCD'))).toBe(true);
      } finally {
        clickSpy.mockRestore();
        vi.unstubAllGlobals();
        if (!db.isOpen()) {
          await db.open();
        }
      }
    }
  );
});
