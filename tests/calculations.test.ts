import { describe, expect, it } from 'vitest';
import {
  formatClockDuration,
  formatDuration,
  getLocalDateString,
  shiftDateString,
} from '../src/utils/date';
import { calculateScaledMacros, sumNutritionEntries } from '../src/utils/nutritionMath';
import {
  computeMainTimeSummary,
  computeRecentPRs,
  computeSectionSummary,
  computeSessionTotals,
  formatSetSummary,
  formatTempoBreakdown,
  formatTimeUnderTension,
  getExerciseProgressSeries,
  getPreviousExercisePerformance,
  getTimeExerciseProgressSeries,
  getWeeklyWorkoutFrequency,
} from '../src/utils/workoutStats';
import type { WorkoutSession } from '../src/db/types';

describe('Utilitários de data local', () => {
  it('formata data local sem sofrer deslocamento UTC', () => {
    const lateNight = new Date(2026, 10, 22, 23, 30, 0); // 22/11/2026 23:30 local
    expect(getLocalDateString(lateNight)).toBe('2026-11-22');
  });

  it('desloca datas corretamente mantendo YYYY-MM-DD', () => {
    expect(shiftDateString('2026-11-01', -1)).toBe('2026-10-31');
    expect(shiftDateString('2026-11-22', 2)).toBe('2026-11-24');
  });

  it('formata durações em MM:SS e HH:MM:SS', () => {
    expect(formatDuration(95)).toBe('01:35');
    expect(formatDuration(3665)).toBe('01:01:05');
    expect(formatClockDuration(95)).toBe('00:01:35');
  });
});

describe('Cálculos nutricionais', () => {
  const chicken = {
    servingGrams: 100,
    calories: 159,
    protein: 32,
    carbs: 0,
    fat: 2.5,
  };

  it('escala macros proporcionalmente em gramas e porções', () => {
    expect(calculateScaledMacros(chicken, 'grams', 150)).toEqual({
      calories: 239,
      protein: 48,
      carbs: 0,
      fat: 3.8,
    });

    expect(calculateScaledMacros(chicken, 'servings', 2)).toEqual({
      calories: 318,
      protein: 64,
      carbs: 0,
      fat: 5,
    });
  });

  it('soma múltiplas entradas diárias corretamente', () => {
    const totals = sumNutritionEntries([
      { calories: 300, protein: 30, carbs: 20.5, fat: 5.2 },
      { calories: 450, protein: 25.4, carbs: 50, fat: 12.1 },
    ]);
    expect(totals).toEqual({
      calories: 750,
      protein: 55.4,
      carbs: 70.5,
      fat: 17.3,
    });
  });
});

describe('Estatísticas de treino', () => {
  const sampleSessions: WorkoutSession[] = [
    {
      id: 's1',
      routineName: 'Treino A',
      status: 'completed',
      date: '2026-11-16',
      startedAt: '2026-11-16T10:00:00.000Z',
      durationSec: 2400,
      totalVolumeKg: 0,
      totalReps: 0,
      totalSets: 0,
      lumbarScore: 1,
      exercises: [
        {
          id: 'we1',
          exerciseId: 'ex-supino',
          exerciseName: 'Supino com Halteres',
          equipment: 'Halteres',
          sets: [
            { id: '1', weightKg: 20, reps: 10, intensity: 'M', rir: 2, completed: true },
            { id: '2', weightKg: 22, reps: 8, intensity: 'P', rir: 1, completed: true },
            { id: '3', weightKg: 30, reps: 10, intensity: 'P', rir: 0, completed: false },
          ],
        },
      ],
    },
    {
      id: 's2',
      routineName: 'Treino A',
      status: 'completed',
      date: '2026-11-20',
      startedAt: '2026-11-20T10:00:00.000Z',
      durationSec: 2500,
      totalVolumeKg: 0,
      totalReps: 0,
      totalSets: 0,
      lumbarScore: 0,
      exercises: [
        {
          id: 'we2',
          exerciseId: 'ex-supino',
          exerciseName: 'Supino com Halteres',
          equipment: 'Halteres',
          sets: [
            { id: '4', weightKg: 24, reps: 8, intensity: 'P', rir: 1, completed: true },
          ],
        },
      ],
    },
  ];

  it('calcula volume, reps e séries contando apenas séries concluídas', () => {
    const totals = computeSessionTotals(sampleSessions[0].exercises);
    expect(totals).toEqual({
      totalVolumeKg: 20 * 10 + 22 * 8,
      totalReps: 18,
      totalSets: 2,
    });
  });

  it('extrai PRs recentes e série temporal de progressão do exercício', () => {
    const prs = computeRecentPRs(sampleSessions, 5);
    expect(prs).toHaveLength(1);
    expect(prs[0]).toMatchObject({
      exerciseId: 'ex-supino',
      maxWeightKg: 24,
      date: '2026-11-20',
    });

    const series = getExerciseProgressSeries(sampleSessions, 'ex-supino');
    expect(series).toEqual([
      { date: '2026-11-16', maxWeightKg: 22, volumeKg: 376, bestReps: 8 },
      { date: '2026-11-20', maxWeightKg: 24, volumeKg: 192, bestReps: 8 },
    ]);
  });

  it('calcula frequência semanal alinhada à segunda-feira', () => {
    const freq = getWeeklyWorkoutFrequency(sampleSessions, 3, '2026-11-22');
    expect(freq.map((w) => w.count)).toEqual([0, 0, 2]);
  });

  it('exclui warmup e cooldown de volume, PRs e progressão, e ignora cardio em PRs/progressão', () => {
    const mixedSessions: WorkoutSession[] = [
      {
        id: 's-mixed-1',
        routineName: 'Treino A',
        status: 'completed',
        date: '2026-11-25',
        startedAt: '2026-11-25T10:00:00.000Z',
        durationSec: 3200,
        totalVolumeKg: 0,
        totalReps: 0,
        totalSets: 0,
        lumbarScore: 1,
        exercises: [
          {
            id: 'wu-cardio',
            exerciseId: 'ex-esteira-caminhada',
            exerciseName: 'Esteira (Caminhada / Inclinada)',
            equipment: 'Esteira',
            section: 'warmup',
            trackingMode: 'cardio',
            sets: [
              {
                id: 'wu-c1',
                weightKg: 99,
                reps: 10,
                durationSec: 300,
                speedKmh: 5,
                inclinePct: 2,
                intensity: 'L',
                rir: null,
                completed: true,
              },
            ],
          },
          {
            id: 'wu-mob',
            exerciseId: 'ex-supino',
            exerciseName: 'Supino com Halteres (aquecimento)',
            equipment: 'Halteres',
            section: 'warmup',
            trackingMode: 'reps',
            sets: [
              {
                id: 'wu-m1',
                weightKg: 50,
                reps: 15,
                intensity: 'L',
                rir: null,
                completed: true,
              },
            ],
          },
          {
            id: 'main-supino',
            exerciseId: 'ex-supino',
            exerciseName: 'Supino com Halteres',
            equipment: 'Halteres',
            section: 'main',
            trackingMode: 'reps',
            sets: [
              { id: 'm1', weightKg: 20, reps: 10, intensity: 'M', rir: 2, completed: true },
              { id: 'm2', weightKg: 22, reps: 8, intensity: 'P', rir: 1, completed: true },
            ],
          },
          {
            id: 'cd-along',
            exerciseId: 'ex-alongamento-peitoral',
            exerciseName: 'Alongamento de Peitoral na Parede',
            equipment: 'Peso corporal',
            section: 'cooldown',
            trackingMode: 'time',
            sets: [
              {
                id: 'cd1',
                weightKg: 40,
                reps: 5,
                durationSec: 30,
                intensity: 'L',
                rir: null,
                completed: true,
              },
            ],
          },
        ],
      },
      {
        id: 's-mixed-2',
        routineName: 'Treino Cardio',
        status: 'completed',
        date: '2026-11-26',
        startedAt: '2026-11-26T10:00:00.000Z',
        durationSec: 1200,
        totalVolumeKg: 0,
        totalReps: 0,
        totalSets: 0,
        lumbarScore: 0,
        exercises: [
          {
            id: 'main-cardio',
            exerciseId: 'ex-bicicleta-ergometrica',
            exerciseName: 'Bicicleta Ergométrica',
            equipment: 'Bicicleta Ergométrica',
            section: 'main',
            trackingMode: 'cardio',
            sets: [
              {
                id: 'mc1',
                weightKg: 100,
                reps: 10,
                durationSec: 600,
                speedKmh: 20,
                inclinePct: null,
                intensity: 'M',
                rir: null,
                completed: true,
              },
            ],
          },
        ],
      },
    ];

    // computeSessionTotals considera apenas seção main
    expect(computeSessionTotals(mixedSessions[0].exercises)).toEqual({
      totalVolumeKg: 20 * 10 + 22 * 8,
      totalReps: 18,
      totalSets: 2,
    });

    // computeRecentPRs e getExerciseProgressSeries ignoram warmup, cooldown e cardio
    const prs = computeRecentPRs(mixedSessions, 10);
    expect(prs).toHaveLength(1);
    expect(prs[0]).toMatchObject({
      exerciseId: 'ex-supino',
      maxWeightKg: 22,
      reps: 8,
      date: '2026-11-25',
    });

    expect(getExerciseProgressSeries(mixedSessions, 'ex-supino')).toEqual([
      { date: '2026-11-25', maxWeightKg: 22, volumeKg: 376, bestReps: 8 },
    ]);
    expect(getExerciseProgressSeries(mixedSessions, 'ex-esteira-caminhada')).toEqual([]);
    expect(getExerciseProgressSeries(mixedSessions, 'ex-bicicleta-ergometrica')).toEqual([]);
    expect(getExerciseProgressSeries(mixedSessions, 'ex-alongamento-peitoral')).toEqual([]);
  });

  it('formata séries nos modos time (com/sem carga) e cardio', () => {
    expect(
      formatSetSummary(
        {
          id: 't1',
          weightKg: 15,
          reps: null,
          durationSec: 45,
          intensity: 'M',
          rir: null,
          completed: true,
        },
        'time'
      )
    ).toBe('15kg · 00:45');

    expect(
      formatSetSummary(
        {
          id: 't2',
          weightKg: null,
          reps: null,
          durationSec: 30,
          intensity: 'L',
          rir: null,
          completed: true,
        },
        'time'
      )
    ).toBe('00:30');

    expect(
      formatSetSummary(
        {
          id: 'c1',
          weightKg: null,
          reps: null,
          durationSec: 300,
          speedKmh: 5,
          inclinePct: 2,
          intensity: 'L',
          rir: null,
          completed: true,
        },
        'cardio'
      )
    ).toBe('05:00 · 5 km/h · 2%');
  });

  it('resume séries concluídas e duração de warmup e cooldown em computeSectionSummary', () => {
    const summary = computeSectionSummary([
      {
        id: 'wu1',
        exerciseId: 'ex-esteira-caminhada',
        exerciseName: 'Esteira',
        equipment: 'Esteira',
        section: 'warmup',
        trackingMode: 'cardio',
        sets: [
          {
            id: 's1',
            weightKg: null,
            reps: null,
            durationSec: 300,
            speedKmh: 5,
            inclinePct: 1,
            intensity: 'L',
            rir: null,
            completed: true,
          },
          {
            id: 's2',
            weightKg: null,
            reps: null,
            durationSec: 120,
            intensity: 'L',
            rir: null,
            completed: false,
          },
        ],
      },
      {
        id: 'wu2',
        exerciseId: 'ex-gato-camelo',
        exerciseName: 'Mobilidade Gato-Camelo',
        equipment: 'Peso corporal',
        section: 'warmup',
        trackingMode: 'reps',
        sets: [
          { id: 's3', weightKg: null, reps: 8, intensity: 'L', rir: null, completed: true },
        ],
      },
      {
        id: 'main1',
        exerciseId: 'ex-supino',
        exerciseName: 'Supino',
        equipment: 'Halteres',
        section: 'main',
        trackingMode: 'reps',
        sets: [
          { id: 's4', weightKg: 20, reps: 10, durationSec: 60, intensity: 'M', rir: 2, completed: true },
        ],
      },
      {
        id: 'cd1',
        exerciseId: 'ex-alongamento-peitoral',
        exerciseName: 'Alongamento de Peitoral',
        equipment: 'Peso corporal',
        section: 'cooldown',
        trackingMode: 'time',
        sets: [
          { id: 's5', weightKg: null, reps: null, durationSec: 30, intensity: 'L', rir: null, completed: true },
          { id: 's6', weightKg: null, reps: null, durationSec: 30, intensity: 'L', rir: null, completed: true },
        ],
      },
    ]);

    expect(summary).toEqual({
      warmupCompletedSets: 2,
      cooldownCompletedSets: 2,
      warmupDurationSec: 300,
      cooldownDurationSec: 60,
      hasWarmup: true,
      hasCooldown: true,
    });
  });

  it('filtra por seção em getPreviousExercisePerformance e formata séries time e cardio', () => {
    const history: WorkoutSession[] = [
      {
        id: 's-prev',
        routineName: 'Treino A',
        status: 'completed',
        date: '2026-11-24',
        startedAt: '2026-11-24T10:00:00.000Z',
        durationSec: 2700,
        totalVolumeKg: 0,
        totalReps: 0,
        totalSets: 0,
        lumbarScore: 1,
        exercises: [
          {
            id: 'e-wu-cardio',
            exerciseId: 'ex-esteira-caminhada',
            exerciseName: 'Esteira (Caminhada / Inclinada)',
            equipment: 'Esteira',
            section: 'warmup',
            trackingMode: 'cardio',
            sets: [
              {
                id: 'sc1',
                weightKg: null,
                reps: null,
                durationSec: 300,
                speedKmh: 5,
                inclinePct: 2,
                intensity: 'L',
                rir: null,
                completed: true,
              },
            ],
          },
          {
            id: 'e-main-time',
            exerciseId: 'ex-prancha',
            exerciseName: 'Prancha Isométrica',
            equipment: 'Peso corporal',
            section: 'main',
            trackingMode: 'time',
            sets: [
              {
                id: 'st1',
                weightKg: 15,
                reps: null,
                durationSec: 45,
                intensity: 'M',
                rir: null,
                completed: true,
              },
              {
                id: 'st2',
                weightKg: null,
                reps: null,
                durationSec: 30,
                intensity: 'M',
                rir: null,
                completed: true,
              },
            ],
          },
          {
            id: 'e-cd-time',
            exerciseId: 'ex-prancha',
            exerciseName: 'Prancha Isométrica',
            equipment: 'Peso corporal',
            section: 'cooldown',
            trackingMode: 'time',
            sets: [
              {
                id: 'st3',
                weightKg: null,
                reps: null,
                durationSec: 20,
                intensity: 'L',
                rir: null,
                completed: true,
              },
            ],
          },
        ],
      },
    ];

    expect(getPreviousExercisePerformance(history, 'ex-esteira-caminhada', 'warmup')).toEqual({
      date: '2026-11-24',
      summary: '05:00 · 5 km/h · 2%',
    });
    expect(getPreviousExercisePerformance(history, 'ex-esteira-caminhada', 'main')).toBeNull();

    expect(getPreviousExercisePerformance(history, 'ex-prancha', 'main')).toEqual({
      date: '2026-11-24',
      summary: '15kg · 00:45 · 00:30',
    });
    expect(getPreviousExercisePerformance(history, 'ex-prancha', 'cooldown')).toEqual({
      date: '2026-11-24',
      summary: '00:20',
    });
  });

  it('interpreta cadência e isola séries por tempo de volume (kg) e PRs, medindo TUT e carga na sustentação', () => {
    expect(formatTempoBreakdown('3-0-3')).toBe('3s subir · 0s pausa · 3s descer');
    expect(formatTempoBreakdown('1-0-4')).toBe('1s subir · 0s pausa · 4s descer');
    expect(formatTempoBreakdown('  ')).toBeNull();
    expect(formatTimeUnderTension(135)).toBe('2m 15s');

    const tendonSessions: WorkoutSession[] = [
      {
        id: 's-tendon-1',
        routineName: 'Treino B',
        status: 'completed',
        date: '2026-11-28',
        startedAt: '2026-11-28T10:00:00.000Z',
        durationSec: 2400,
        totalVolumeKg: 0,
        totalReps: 0,
        totalSets: 0,
        lumbarScore: 0,
        exercises: [
          {
            id: 'we-wall-sit',
            exerciseId: 'ex-wall-sit-isometrico',
            exerciseName: 'Agachamento Isométrico na Parede (Wall Sit)',
            equipment: 'Peso corporal',
            section: 'main',
            trackingMode: 'time',
            tendonProtocol: 'isometric',
            targetDurationSec: 45,
            sets: [
              { id: 'ws-1', weightKg: 10, reps: 99, durationSec: 45, intensity: 'M', rir: 2, completed: true },
              { id: 'ws-2', weightKg: 15, reps: null, durationSec: 45, intensity: 'P', rir: 1, completed: true },
            ],
          },
          {
            id: 'we-flexora-hsr',
            exerciseId: 'ex-flexora-sentado-hsr',
            exerciseName: 'Cadeira Flexora Sentado HSR',
            equipment: 'Máquina',
            section: 'main',
            trackingMode: 'reps',
            tendonProtocol: 'hsr',
            tempo: '3-0-3',
            sets: [
              { id: 'fh-1', weightKg: 40, reps: 10, intensity: 'M', rir: 2, completed: true },
            ],
          },
        ],
      },
      {
        id: 's-tendon-2',
        routineName: 'Treino B',
        status: 'completed',
        date: '2026-11-30',
        startedAt: '2026-11-30T10:00:00.000Z',
        durationSec: 2500,
        totalVolumeKg: 0,
        totalReps: 0,
        totalSets: 0,
        lumbarScore: 0,
        exercises: [
          {
            id: 'we-wall-sit-2',
            exerciseId: 'ex-wall-sit-isometrico',
            exerciseName: 'Agachamento Isométrico na Parede (Wall Sit)',
            equipment: 'Peso corporal',
            section: 'main',
            trackingMode: 'time',
            tendonProtocol: 'isometric',
            targetDurationSec: 45,
            sets: [
              { id: 'ws-3', weightKg: 20, reps: null, durationSec: 50, intensity: 'P', rir: 1, completed: true },
            ],
          },
        ],
      },
    ];

    expect(computeSessionTotals(tendonSessions[0].exercises)).toEqual({
      totalVolumeKg: 400,
      totalReps: 10,
      totalSets: 3,
    });

    const prs = computeRecentPRs(tendonSessions, 10);
    expect(prs.map((p) => p.exerciseId)).toEqual(['ex-flexora-sentado-hsr']);
    expect(getExerciseProgressSeries(tendonSessions, 'ex-wall-sit-isometrico')).toEqual([]);

    expect(computeMainTimeSummary(tendonSessions[0].exercises)).toEqual({
      timeCompletedSets: 2,
      totalTimeUnderTensionSec: 90,
      maxHoldWeightKg: 15,
      hasTimeSets: true,
    });

    expect(getTimeExerciseProgressSeries(tendonSessions, 'ex-wall-sit-isometrico')).toEqual([
      { date: '2026-11-28', totalDurationSec: 90, maxDurationSec: 45, maxWeightKg: 15, completedSets: 2 },
      { date: '2026-11-30', totalDurationSec: 50, maxDurationSec: 50, maxWeightKg: 20, completedSets: 1 },
    ]);
  });
});
