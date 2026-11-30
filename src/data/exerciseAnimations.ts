import type { ExerciseAnimationSpec } from './animations/types';
import { CORE_CHEST_ANIMATIONS } from './animations/coreChest';
import { BACK_SHOULDERS_ANIMATIONS } from './animations/backShoulders';
import { ARMS_LEGS_ANIMATIONS } from './animations/armsLegs';
import { FOREARMS_ARMS_EXTRA_ANIMATIONS } from './animations/forearmsArmsExtra';
import { CHEST_BACK_EXTRA_ANIMATIONS } from './animations/chestBackExtra';
import { SHOULDERS_CORE_MOBILITY_EXTRA_ANIMATIONS } from './animations/shouldersCoreMobilityExtra';
import { LEGS_EXTRA_ANIMATIONS } from './animations/legsExtra';
import { WARMUP_COOLDOWN_ANIMATIONS } from './animations/warmupCooldown';
import { TENDON_ANIMATIONS } from './animations/tendons';

export * from './animations/types';

// Coordenadas padronizadas em viewBox 0 0 320 220 (chão padrão em y = 190)
export const EXERCISE_ANIMATIONS: Record<string, ExerciseAnimationSpec> = {
  ...CORE_CHEST_ANIMATIONS,
  ...BACK_SHOULDERS_ANIMATIONS,
  ...ARMS_LEGS_ANIMATIONS,
  ...FOREARMS_ARMS_EXTRA_ANIMATIONS,
  ...CHEST_BACK_EXTRA_ANIMATIONS,
  ...SHOULDERS_CORE_MOBILITY_EXTRA_ANIMATIONS,
  ...LEGS_EXTRA_ANIMATIONS,
  ...WARMUP_COOLDOWN_ANIMATIONS,
  ...TENDON_ANIMATIONS,
};
