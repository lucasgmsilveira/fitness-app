// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db/database';
import { INITIAL_GOAL, ensureInitialSeed, resetDatabase } from '../src/db/seed';
import type { MealEntry } from '../src/db/types';
import { INITIAL_FOODS } from '../src/data/foodCatalog';
import { AddMealEntryModal } from '../src/features/nutrition/AddMealEntryModal';
import { NutritionPage } from '../src/features/nutrition/NutritionPage';
import { getLocalDateString, shiftDateString } from '../src/utils/date';

let host: HTMLDivElement;
let root: Root;
let prevActEnv: unknown;

function findButtonByText(container: ParentNode, text: string): HTMLButtonElement | undefined {
  return [...container.querySelectorAll('button')].find((b) => b.textContent?.includes(text));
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

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', prevActEnv);
});

describe('AddMealEntryModal — aba Recentes padrão', () => {
  it('mantém Todos primeiro e Recentes em segundo já ativo, exibindo todos os recentes sem limite de 4', () => {
    const recentIds = [
      'fd-frango',
      'fd-arroz',
      'fd-feijao',
      'fd-ovo',
      'fd-aveia',
      'fd-banana',
      'fd-tilapia',
      'fd-patinho',
    ];

    act(() => {
      root.render(
        createElement(AddMealEntryModal, {
          open: true,
          onClose: () => {},
          date: '2026-12-01',
          initialMealType: 'almoco',
          foods: INITIAL_FOODS,
          recentFoodIds: recentIds,
        })
      );
    });

    const buttons = [...host.querySelectorAll('button')];
    const todosBtn = buttons.find((b) => b.textContent?.trim() === 'Todos');
    const recentesBtn = buttons.find((b) => b.textContent?.trim() === 'Recentes');
    expect(todosBtn).toBeTruthy();
    expect(recentesBtn).toBeTruthy();
    expect(buttons.indexOf(todosBtn!)).toBeLessThan(buttons.indexOf(recentesBtn!));
    expect(recentesBtn!.getAttribute('aria-pressed')).toBe('true');
    expect(todosBtn!.getAttribute('aria-pressed')).toBe('false');

    for (const id of recentIds) {
      const food = INITIAL_FOODS.find((f) => f.id === id)!;
      expect(host.textContent).toContain(food.name);
    }

    const foodListButtons = [...host.querySelectorAll('.max-h-72 button')];
    expect(foodListButtons).toHaveLength(recentIds.length);

    act(() => {
      todosBtn!.click();
    });

    expect(todosBtn!.getAttribute('aria-pressed')).toBe('true');
    expect(recentesBtn!.getAttribute('aria-pressed')).toBe('false');
    expect([...host.querySelectorAll('.max-h-72 button')].length).toBe(INITIAL_FOODS.length);
  });

  it('quando não há alimentos recentes, inicia na aba Recentes e permite ir para Todos', () => {
    act(() => {
      root.render(
        createElement(AddMealEntryModal, {
          open: true,
          onClose: () => {},
          date: '2026-12-01',
          initialMealType: 'cafe',
          foods: INITIAL_FOODS,
          recentFoodIds: [],
        })
      );
    });

    const recentesBtn = findButtonByText(host, 'Recentes')!;
    const todosBtn = findButtonByText(host, 'Todos')!;
    expect(recentesBtn.getAttribute('aria-pressed')).toBe('true');
    expect(host.textContent).toContain('Nenhum alimento recente ainda.');

    const switchBtn = findButtonByText(host, 'Ver todos os alimentos')!;
    act(() => {
      switchBtn.click();
    });

    expect(todosBtn.getAttribute('aria-pressed')).toBe('true');
    expect([...host.querySelectorAll('.max-h-72 button')].length).toBe(INITIAL_FOODS.length);
  });
});

describe('NutritionPage — copiar refeição individual do dia anterior', () => {
  it('exibe opção individual apenas para refeições em branco que existam no dia anterior e copia somente a refeição selecionada', async () => {
    const today = getLocalDateString();
    const yesterday = shiftDateString(today, -1);

    const prevEntries: MealEntry[] = [
      {
        id: 'me-prev-cafe-1',
        date: yesterday,
        mealType: 'cafe',
        foodId: 'fd-ovo',
        foodName: 'Ovo de Galinha Cozido',
        unitMode: 'servings',
        quantity: 2,
        calories: 146,
        protein: 12.6,
        carbs: 1.2,
        fat: 9.6,
        fiber: 0,
        createdAt: '2026-11-30T08:00:00.000Z',
      },
      {
        id: 'me-prev-cafe-2',
        date: yesterday,
        mealType: 'cafe',
        foodId: 'fd-banana',
        foodName: 'Banana Prata',
        unitMode: 'servings',
        quantity: 1,
        calories: 89,
        protein: 1.2,
        carbs: 23,
        fat: 0.1,
        fiber: 1.8,
        createdAt: '2026-11-30T08:05:00.000Z',
      },
      {
        id: 'me-prev-almoco-1',
        date: yesterday,
        mealType: 'almoco',
        foodId: 'fd-frango',
        foodName: 'Peito de Frango Grelhado',
        unitMode: 'grams',
        quantity: 150,
        calories: 239,
        protein: 48,
        carbs: 0,
        fat: 3.8,
        fiber: 0,
        createdAt: '2026-11-30T12:30:00.000Z',
      },
    ];

    await db.mealEntries.bulkPut(prevEntries);

    act(() => {
      root.render(
        createElement(NutritionPage, {
          foods: INITIAL_FOODS,
          mealEntries: prevEntries,
          goal: INITIAL_GOAL,
          dailyCheckins: [],
        })
      );
    });

    const copyCafeBtn = findButtonByText(host, 'Copiar café da manhã do dia anterior (2 itens)');
    const copyAlmocoBtn = findButtonByText(host, 'Copiar almoço do dia anterior (1 item)');
    expect(copyCafeBtn).toBeTruthy();
    expect(copyAlmocoBtn).toBeTruthy();
    expect(findButtonByText(host, 'Copiar lanche do dia anterior')).toBeUndefined();
    expect(findButtonByText(host, 'Copiar jantar do dia anterior')).toBeUndefined();
    expect(findButtonByText(host, 'Copiar ceia do dia anterior')).toBeUndefined();
    expect(findButtonByText(host, 'Copiar refeições do dia anterior (3 itens)')).toBeTruthy();

    await act(async () => {
      copyCafeBtn!.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    const updatedEntries = await db.mealEntries.toArray();
    const todayEntries = updatedEntries.filter((e) => e.date === today);
    expect(todayEntries).toHaveLength(2);
    expect(todayEntries.every((e) => e.mealType === 'cafe')).toBe(true);
    expect(todayEntries.map((e) => e.id).every((id) => !id.startsWith('me-prev-'))).toBe(true);

    act(() => {
      root.render(
        createElement(NutritionPage, {
          foods: INITIAL_FOODS,
          mealEntries: updatedEntries,
          goal: INITIAL_GOAL,
          dailyCheckins: [],
        })
      );
    });

    expect(findButtonByText(host, 'Copiar café da manhã do dia anterior')).toBeUndefined();
    expect(findButtonByText(host, 'Copiar refeições do dia anterior')).toBeUndefined();
    expect(findButtonByText(host, 'Copiar almoço do dia anterior (1 item)')).toBeTruthy();
  });
});
