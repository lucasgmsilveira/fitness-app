// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ExerciseExecutionPlayer, ExerciseExecutionScene } from '../src/components/exercises/ExerciseExecutionScene';
import { EXERCISE_ANIMATIONS as animations, exerciseViews, type AnimationView } from '../src/data/exerciseAnimations';
import { dumbbellAxis, executionPose, pallofPlan, ropeRing } from '../src/data/animations/executionGeometry';

function scene(id: string, view: AnimationView, progress: number) {
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(createElement(ExerciseExecutionScene, { spec: animations[id], view, progress }));
  return container.querySelector('svg[role="img"]')!;
}

describe('Geometria e profundidade das animações', () => {
  it('conserva os segmentos e mantém as juntas no quadro em 101 posições de cada exercício', () => {
    for (const spec of Object.values(animations)) {
      const rest = executionPose(spec, 0);
      function lengths({ side, front }: typeof rest) {
        return (['near', 'far'] as const).flatMap(s => {
          const f = s === 'near' ? 'right' : 'left';
          const bones = [
            [side.shoulder, side[`${s}Elbow`], front[`${f}Shoulder`], front[`${f}Elbow`]],
            [side[`${s}Elbow`], side[`${s}Hand`], front[`${f}Elbow`], front[`${f}Hand`]],
            [side.hip, side[`${s}Knee`], front[`${f}Hip`], front[`${f}Knee`]],
            [side[`${s}Knee`], side[`${s}Foot`], front[`${f}Knee`], front[`${f}Foot`]],
          ];
          return bones.map(([a, b, c, d]) => Math.hypot(a.x - b.x, a.y - b.y, c.x - d.x));
        });
      }
      const reference = lengths(rest);
      let maxError = 0;
      let inBounds = true;
      for (let i = 0; i <= 100; i++) {
        const sample = executionPose(spec, i / 100);
        const cameras = spec.topReplacesSide ? [pallofPlan(sample.side, sample.front), sample.front] : [sample.side, sample.front];
        for (const camera of cameras) {
          for (const point of Object.values(camera)) {
            if (typeof point === 'object') inBounds &&= point.x >= 0 && point.x <= 320 && point.y >= 0 && point.y <= 220;
          }
        }
        lengths(sample).forEach((n, j) => { maxError = Math.max(maxError, Math.abs(n - reference[j])); });
      }
      expect(maxError, spec.exerciseId).toBeLessThan(0.01);
      expect(inBounds, spec.exerciseId).toBe(true);
    }
  });

  it('projeta a inclinação real dos pesos na elevação lateral, martelo e testa', () => {
    function axis(id: string, view: AnimationView, t: number) {
      const spec = animations[id];
      const { side } = executionPose(spec, t);
      return dumbbellAxis(spec, view, side.nearElbow, side.nearHand);
    }
    for (const t of [0, .25, .5, .75, 1]) {
      expect(axis('ex-elevacao-lateral', 'side', t)).toEqual({ x: 1, y: 0, towardCamera: 0 });
    }
    expect(Math.abs(axis('ex-rosca-martelo', 'front', 0).y)).toBeLessThan(.25);
    expect(Math.abs(axis('ex-rosca-martelo', 'front', .5).y)).toBeGreaterThan(.9);
    expect(Math.abs(axis('ex-triceps-testa-halter', 'top', 0).towardCamera)).toBeGreaterThan(.8);
    expect(Math.abs(axis('ex-triceps-testa-halter', 'top', 1).towardCamera)).toBeLessThan(.15);
    for (const [id, view] of [['ex-rosca-martelo', 'front'], ['ex-triceps-testa-halter', 'top']] as const) {
      const plates = (t: number) => scene(id, view, t).querySelector('[data-load="dumbbell"] ellipse')?.getAttribute('rx');
      expect(plates(0)).not.toEqual(plates(.5));
    }
  });

  it('preserva apoios, sobreposições e a geometria das duas novas vistas superiores', () => {
    const pallof = animations['ex-pallof-press'];
    const bench = animations['ex-supino-halter'];
    expect(exerciseViews(pallof)).toEqual(['top', 'front']);
    expect(exerciseViews(bench)).toEqual(['side', 'top']);
    const plans = [0, .25, .5, .75, 1].map(t => {
      const { side, front } = executionPose(pallof, t);
      return pallofPlan(side, front);
    });
    for (const [i, plan] of plans.entries()) {
      expect(plan.leftShoulder).toEqual(plans[0].leftShoulder);
      expect(plan.rightFoot).toEqual(plans[0].rightFoot);
      expect(plan.leftHand.y).toBeCloseTo(plan.rightHand.y);
      if (i > 0) expect(plan.rightHand.y).toBeLessThan(plans[i - 1].rightHand.y);
    }
    const start = executionPose(bench, 0).front, end = executionPose(bench, 1).front;
    expect(Math.hypot(start.rightElbow.x - start.rightHand.x, start.rightElbow.y - start.rightHand.y)).toBeLessThan(5);
    expect(end.rightHand.x - end.leftHand.x).toBeGreaterThan(25);
    expect(end.rightHand.x).toBeLessThan(start.rightHand.x);
    for (const t of [0, .5, 1]) {
      const pose = executionPose(animations['ex-agach-bulgaro'], t);
      expect(pose.front.leftFoot.y).toBe(147);
      expect(pose.side.farFoot.y).toBe(145);
      const squat = scene('ex-agach-bulgaro', 'front', t);
      const order = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      expect(order(squat.querySelector('[data-part="shins"]')!, squat.querySelector('[data-part="thighs"]')!)).toBe(true);
      const fly = scene('ex-voador-invertido', 'side', t);
      const torso = fly.querySelector('[data-part="torso"]')!;
      const lever = fly.querySelector('[data-part="near-lever"]')!;
      expect(order(fly.querySelector('[data-part="far-lever"]')!, torso)).toBe(true);
      expect(order(torso, lever)).toBe(true);
      expect(order(lever, fly.querySelector('[data-part="near-hand"]')!)).toBe(true);
      const curl = scene('ex-cadeira-flexora', 'front', t);
      for (const foot of curl.querySelectorAll('[data-part="foot"]')) {
        expect(order(curl.querySelector('[data-part="thigh-pad"]')!, foot)).toBe(true);
      }
      const { front } = executionPose(animations['ex-cadeira-flexora'], t);
      expect(front.leftFoot.y + 5).toBeLessThan(188);
      expect(curl.querySelectorAll('[data-part="foot"]')).toHaveLength(2);
      expect(scene('ex-triceps-frances-halter', 'front', t).querySelectorAll('[data-load="dumbbell"]')).toHaveLength(1);
    }
  });

  it('usa a câmera selecionada na reprodução e nas duas imagens de fase', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    const previous = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
    let tick: FrameRequestCallback | undefined;
    const frames = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      tick = callback;
      return 1;
    });
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    const click = async (label: string) => {
      const button = [...host.querySelectorAll('button')].find(b => b.textContent === label);
      expect(button).toBeDefined();
      await act(async () => button!.click());
    };
    try {
      for (const id of ['ex-pallof-press', 'ex-supino-halter']) {
        await act(async () => root.render(createElement(ExerciseExecutionPlayer, {
          key: id, spec: animations[id], phaseLabels: { start: 'Início', end: 'Fim' },
        })));
        await click('Vista Superior');
        expect(host.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toContain('superior');
        const hand = () => host.querySelector('svg[role="img"] [data-part="right-hand"]')?.getAttribute('transform');
        const initial = hand();
        expect(initial).toBeTruthy();
        for (let time = 100; time <= 600; time += 100) {
          await act(async () => tick!(time));
        }
        expect(hand()).not.toBe(initial);
        await click('Fases (2 imagens)');
        expect(host.querySelectorAll('svg[aria-label*="superior"]')).toHaveLength(2);
        expect(hand()).toBe(initial);
      }
    } finally {
      await act(async () => root.unmount());
      frames.mockRestore();
      clock.mockRestore();
      Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', previous);
    }
  });

  it('valida articulação de punho, halter frontal, rotação externa unilateral, coluna e cabos nos novos exercícios', () => {
    const order = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

    // 1. Articulação de punho: antebraço imóvel no apoio enquanto o halter acompanha a flexão/extensão
    for (const id of ['ex-flexao-punho-halter', 'ex-extensao-punho-halter']) {
      const spec = animations[id];
      const p0 = executionPose(spec, 0);
      const p1 = executionPose(spec, 1);
      expect(p0.side.nearElbow).toEqual(p1.side.nearElbow);
      expect(p0.side.nearHand).toEqual(p1.side.nearHand);
      const db0 = scene(id, 'side', 0).querySelector('[data-load="dumbbell"] path')?.getAttribute('d');
      const db1 = scene(id, 'side', 1).querySelector('[data-load="dumbbell"] path')?.getAttribute('d');
      const hand0 = scene(id, 'side', 0).querySelector('[data-part="near-hand"]')?.getAttribute('transform');
      const hand1 = scene(id, 'side', 1).querySelector('[data-part="near-hand"]')?.getAttribute('transform');
      expect(db0).toBeTruthy();
      expect(hand0).not.toBe(hand1);
      expect(db0).toBe(db1); // mesmo comprimento da haste, mas deslocada pelo grupo pai / handPos
    }

    // 2. Halter vertical em primeiro plano no Goblet e entre as pernas no Sumô
    for (const id of ['ex-agach-goblet', 'ex-agach-sumo-halter']) {
      const frontSvg = scene(id, 'front', 0.5);
      expect(frontSvg.querySelectorAll('[data-load="dumbbell"]')).toHaveLength(1);
    }
    const sumoSide = scene('ex-agach-sumo-halter', 'side', 1);
    expect(order(sumoSide.querySelector('[data-load="dumbbell"]')!, sumoSide.querySelector('[data-part="torso"]')!)).toBe(true);

    // 3. Rotação externa na polia: vista superior unilateral com cotovelo direito fixo e ombros imóveis
    const extRot = animations['ex-rotacao-externa-polia'];
    expect(exerciseViews(extRot)).toEqual(['top', 'front']);
    const rotTop0 = pallofPlan(executionPose(extRot, 0).side, executionPose(extRot, 0).front, false);
    const rotTop1 = pallofPlan(executionPose(extRot, 1).side, executionPose(extRot, 1).front, false);
    expect(rotTop0.rightShoulder).toEqual(rotTop1.rightShoulder);
    expect(rotTop0.rightElbow).toEqual(rotTop1.rightElbow);
    expect(rotTop1.rightHand.x).toBeGreaterThan(rotTop0.rightHand.x + 40);

    // 4. Gato-Camelo: coluna altera curvatura entre 0 e 1 mantendo mãos e joelhos fixos
    const cat0 = scene('ex-gato-camelo', 'side', 0).querySelector('[data-part="torso"] path')?.getAttribute('d');
    const cat1 = scene('ex-gato-camelo', 'side', 1).querySelector('[data-part="torso"] path')?.getAttribute('d');
    expect(cat0).toBeTruthy();
    expect(cat0).not.toBe(cat1);

    // 5. Pull-Through (corda entre as pernas), Abdução na polia, Suspensão na barra e Barra na polia
    const pullSide = scene('ex-pull-through-polia', 'side', 0.5);
    expect(order(pullSide.querySelector('[data-part="rope"]')!, pullSide.querySelector('[data-part="torso"]')!)).toBe(true);
    expect(scene('ex-abducao-quadril-polia', 'front', 0.5).querySelectorAll('circle[stroke="#CBD5E1"]').length).toBeGreaterThanOrEqual(1);
    expect(scene('ex-suspensao-barra', 'front', 0.5).querySelector('svg, line')).toBeTruthy();
    expect(scene('ex-rosca-polia-baixa', 'front', 0.5).querySelectorAll('line').length).toBeGreaterThanOrEqual(3);
    expect(scene('ex-pulldown-polia', 'front', 0.5).querySelectorAll('line').length).toBeGreaterThanOrEqual(3);

    // 6. Dead Hang isométrico sem balanço isolado de cabeça
    const hang = animations['ex-suspensao-barra'];
    expect(hang.side.start.head).toEqual(hang.side.end.head);
    expect(hang.front.start.head).toEqual(hang.front.end.head);

    // 7. Tríceps francês na polia: polia e anel da corda sempre acima da cabeça, corda atrás dos braços na frontal
    const frPulley = animations['ex-triceps-frances-polia'];
    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      const pose = executionPose(frPulley, p);
      const ring = ropeRing(frPulley, pose.side, pose.front);
      expect(ring.side.y).toBeLessThan(pose.side.head.y - 10);
      expect(frPulley.front.apparatusConfig?.anchorY ?? 999).toBeLessThan(pose.front.head.y - 20);
      const frFront = scene('ex-triceps-frances-polia', 'front', p);
      expect(order(frFront.querySelector('[data-part="rope"]')!, frFront.querySelector('[data-part="upper-arms"]')!)).toBe(true);
    }

    // 8. Tríceps francês sentado (halter): antebraços atrás dos braços/cotovelos no início (progress = 0)
    const frDumbbellFront0 = scene('ex-triceps-frances-halter', 'front', 0);
    expect(order(frDumbbellFront0.querySelector('[data-part="left-forearm"]')!, frDumbbellFront0.querySelector('[data-part="upper-arms"]')!)).toBe(true);
    expect(order(frDumbbellFront0.querySelector('[data-part="right-forearm"]')!, frDumbbellFront0.querySelector('[data-part="upper-arms"]')!)).toBe(true);

    // 9. Orientação estável das mãos na vista frontal (sem girar 180° ao cruzar o cotovelo)
    const handAngle = (id: string, part: 'left-hand' | 'right-hand', p: number) => {
      const tf = scene(id, 'front', p).querySelector(`[data-part="${part}"]`)?.getAttribute('transform') ?? '';
      const match = /rotate\(([-\d.]+)\)/.exec(tf);
      expect(match, `${id} ${part}@${p}`).toBeTruthy();
      return Number(match![1]);
    };
    for (const [id, part] of [
      ['ex-rosca-polia-baixa', 'left-hand'],
      ['ex-rosca-polia-baixa', 'right-hand'],
      ['ex-rosca-inversa-halter', 'right-hand'],
      ['ex-flexao-punho-halter', 'right-hand'],
      ['ex-extensao-punho-halter', 'right-hand'],
      ['ex-pulldown-polia', 'right-hand'],
      ['ex-rosca-concentrada', 'right-hand'],
      ['ex-rotacao-externa-polia', 'right-hand'],
    ] as const) {
      const base = handAngle(id, part, 0);
      for (const p of [0.25, 0.5, 0.75, 1]) {
        expect(handAngle(id, part, p), `${id} ${part}@${p}`).toBeCloseTo(base, 5);
      }
    }

    // 10. Mergulho na máquina (vista lateral): alavanca móvel próxima sempre à frente do tronco
    for (const p of [0, 0.5, 1]) {
      const dipSide = scene('ex-mergulho-maquina', 'side', p);
      expect(order(dipSide.querySelector('[data-part="far-lever"]')!, dipSide.querySelector('[data-part="torso"]')!)).toBe(true);
      expect(order(dipSide.querySelector('[data-part="torso"]')!, dipSide.querySelector('[data-part="near-lever"]')!)).toBe(true);
      expect(order(dipSide.querySelector('[data-part="near-lever"]')!, dipSide.querySelector('[data-part="near-hand"]')!)).toBe(true);
    }
  });
});
