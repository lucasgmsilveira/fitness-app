import { useEffect, useId, useRef, useState } from 'react';
import { Eye, Pause, Play } from 'lucide-react';
import {
  exerciseViews,
  interpolateScalar,
  type ActiveBodyRegion,
  type AnimationView,
  type ApparatusConfig,
  type ApparatusPreset,
  type ExerciseAnimationSpec,
  type FrontPose,
  type FrontViewSpec,
  type GripType,
  type LoadStyle,
  type Point2D,
  type SidePose,
  type SideViewSpec,
} from '../../data/animations/types';

import { dumbbellAxis, executionPose, pallofPlan, ropeRing } from '../../data/animations/executionGeometry';
import { ProjectedDumbbell } from './ProjectedDumbbell';

const ACTIVE_FILL = '#D95353';
const ACTIVE_ACCENT = '#E56B6B';

const GRIP_LABELS: Record<GripType, string> = {
  pronated: 'Pronada',
  supinated: 'Supinada',
  neutral: 'Neutra',
  open: 'Aberta',
  mixed: 'Mista',
};

interface ExerciseExecutionSceneProps {
  spec: ExerciseAnimationSpec;
  view?: AnimationView;
  progress: number;
  label?: string;
  compact?: boolean;
}

function midPoint(a: Point2D, b: Point2D): Point2D {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function subSegment(a: Point2D, b: Point2D, f0: number, f1: number): [Point2D, Point2D] {
  return [
    { x: a.x + (b.x - a.x) * f0, y: a.y + (b.y - a.y) * f0 },
    { x: a.x + (b.x - a.x) * f1, y: a.y + (b.y - a.y) * f1 },
  ];
}

function resolveFrontCableTargets(
  pose: FrontPose,
  cfg: ApparatusConfig,
  exerciseId: string,
  ax: number,
  ay: number
): Point2D[] {
  if (cfg.cableHand === 'left') return [pose.leftHand];
  if (cfg.cableHand === 'right') return [pose.rightHand];
  if (cfg.cableHand === 'center') return [midPoint(pose.leftHand, pose.rightHand)];
  if (cfg.cableHand === 'both') {
    const handDist = Math.hypot(
      pose.leftHand.x - pose.rightHand.x,
      pose.leftHand.y - pose.rightHand.y
    );
    return handDist < 20
      ? [midPoint(pose.leftHand, pose.rightHand)]
      : [pose.leftHand, pose.rightHand];
  }
  if (exerciseId === 'ex-elevacao-lateral-cabo') {
    return [pose.rightHand];
  }
  const leftDist = Math.hypot(pose.leftHand.x - ax, pose.leftHand.y - ay);
  const rightDist = Math.hypot(pose.rightHand.x - ax, pose.rightHand.y - ay);
  return leftDist <= rightDist ? [pose.leftHand] : [pose.rightHand];
}

function resolveSideCableTargets(pose: SidePose, cfg: ApparatusConfig): Point2D[] {
  if (cfg.cableHand === 'far') return [pose.farHand];
  if (cfg.cableHand === 'center') return [midPoint(pose.farHand, pose.nearHand)];
  if (cfg.cableHand === 'both') return [pose.farHand, pose.nearHand];
  return [pose.nearHand];
}

function Limb({
  a,
  b,
  width,
  fill,
  stroke,
  highlight = false,
  highlightOpacity = 0.75,
}: {
  a: Point2D;
  b: Point2D;
  width: number;
  fill: string;
  stroke: string;
  highlight?: boolean;
  highlightOpacity?: number;
}) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < width * 0.7) {
    return <ellipse cx={(a.x + b.x) / 2} cy={(a.y + b.y) / 2} rx={width * 0.54} ry={width * 0.5} fill={highlight ? ACTIVE_FILL : fill} stroke={stroke} />;
  }
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  // Local axes follow the bone. The muscle belly narrows towards the distal joint.
  return (
    <g transform={`translate(${a.x} ${a.y}) rotate(${angle})`}>
      <g transform={`scale(${Math.max(1, length)} ${width})`}>
        <path
          d="M0 -.4 C.18 -.61 .42 -.72 .66 -.46 S.88 -.31 1 -.29
             C1.08 -.23 1.08 .21 1 .29 C.81 .32 .64 .31 .45 .49
             C.27 .62 .09 .58 0 .4 Q-.11 0 0 -.4Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.1"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M.04 -.24 C.21 -.56 .47 -.59 .73 -.32
             C.52 -.34 .29 -.03 .04 -.24Z"
          fill={highlight ? ACTIVE_ACCENT : '#DCE6F8'}
          opacity={highlight ? highlightOpacity : 0.19}
        />
        {highlight && (
          <path
            d="M.08 .13 Q.35 -.18 .79 -.18 Q.38 .53 .08 .32Z"
            fill={ACTIVE_FILL}
            opacity={highlightOpacity}
          />
        )}
      </g>
    </g>
  );
}

function SideTorso({
  shoulder,
  hip,
  faceDir,
  activeSet,
  highlightOpacity,
  archOffset = 0,
}: {
  shoulder: Point2D;
  hip: Point2D;
  faceDir: 1 | -1;
  activeSet: Set<ActiveBodyRegion>;
  highlightOpacity: number;
  archOffset?: number;
}) {
  const length = Math.max(1, Math.hypot(hip.x - shoulder.x, hip.y - shoulder.y));
  const angle = (Math.atan2(hip.y - shoulder.y, hip.x - shoulder.x) * 180) / Math.PI;
  const torsoDepth = 22;
  const arch = archOffset / torsoDepth;

  // In this local frame (+x from shoulder -> hip), local -y is always the anterior (chest/abs)
  // side matching Head's `facing` across upright, inclined, supine and prone poses.
  return (
    <g data-part="torso" transform={`translate(${shoulder.x} ${shoulder.y}) rotate(${angle})`}>
      <g transform={`scale(${length} ${torsoDepth * faceDir})`}>
        {/* Base anatomical side torso */}
        <path
          d={`M0 -.34 C.16 ${-.62 + arch * 0.55} .36 ${-.61 + arch * 0.85} .50 ${-.45 + arch} C.66 ${-.35 + arch * 0.85} .84 ${-.37 + arch * 0.5} .98 -.34
             C1.09 -.25 1.11 .28 .98 .45 C.80 ${.50 + arch * 0.55} .64 ${.29 + arch} .46 ${.35 + arch}
             C.28 ${.44 + arch * 0.8} .12 ${.46 + arch * 0.45} 0 .34 Q-.10 0 0 -.34Z`}
          fill="#3E465B"
          stroke="#808BA4"
          strokeWidth="1.15"
          vectorEffect="non-scaling-stroke"
        />
        {/* Subtle anterior ribcage shading */}
        <path
          d={`M.08 -.28 C.20 ${-.54 + arch * 0.45} .38 ${-.54 + arch * 0.7} .48 ${-.40 + arch * 0.8} C.38 ${-.22 + arch * 0.65} .22 ${-.14 + arch * 0.4} .08 -.28Z`}
          fill={activeSet.has('chest') ? ACTIVE_FILL : '#56617A'}
          opacity={activeSet.has('chest') ? highlightOpacity : 0.65}
        />
        {/* Abdomen / obliques */}
        {(activeSet.has('abs') || activeSet.has('obliques')) && (
          <path
            d={`M.44 ${-.38 + arch * 0.85} C.60 ${-.32 + arch * 0.9} .76 ${-.33 + arch * 0.6} .86 ${-.30 + arch * 0.35} L.84 ${-.04 + arch * 0.35} C.68 ${-.05 + arch * 0.7} .52 ${-.08 + arch * 0.85} .43 ${-.12 + arch * 0.85}Z`}
            fill={activeSet.has('abs') ? ACTIVE_FILL : ACTIVE_ACCENT}
            opacity={highlightOpacity}
          />
        )}
        {/* Upper back / lats / traps */}
        {(activeSet.has('lats') || activeSet.has('upper-back') || activeSet.has('traps')) && (
          <path
            d={`M.06 ${.06 + arch * 0.25} C.20 ${.04 + arch * 0.5} .42 ${.05 + arch * 0.85} .58 ${.12 + arch * 0.85} C.52 ${.30 + arch * 0.85} .30 ${.41 + arch * 0.65} .08 ${.33 + arch * 0.25}Z`}
            fill={ACTIVE_FILL}
            opacity={highlightOpacity}
          />
        )}
        {/* Lower back */}
        {activeSet.has('lower-back') && (
          <path
            d={`M.54 ${.08 + arch * 0.85} C.66 ${.07 + arch * 0.85} .78 ${.10 + arch * 0.6} .84 ${.16 + arch * 0.4} C.80 ${.33 + arch * 0.55} .68 ${.37 + arch * 0.8} .54 ${.28 + arch * 0.85}Z`}
            fill={ACTIVE_FILL}
            opacity={highlightOpacity}
          />
        )}
        {/* Pelvis / shorts band */}
        <path
          d="M.77 -.34 Q.86 .04 .77 .38 L.98 .45 C1.11 .28 1.09 -.25 .98 -.34Z"
          fill="#2D3548"
        />
        {/* Glutes highlight */}
        {activeSet.has('glutes') && (
          <path
            d="M.79 .06 C.92 .04 1.06 .14 1.04 .34 C.98 .49 .82 .48 .76 .34Z"
            fill={ACTIVE_FILL}
            opacity={highlightOpacity}
          />
        )}
      </g>
    </g>
  );
}

function Head({ head, neck, facing, endOn }: { head: Point2D; neck: Point2D; facing?: number; endOn?: FrontViewSpec['endOn'] }) {
  if (endOn) {
    return <g transform={`translate(${head.x} ${head.y})`}>
      <ellipse rx="10.4" ry="10.9" fill="#BFACA2" stroke="#C9BBC0" />
      <path d={endOn === 'prone' ? 'M-10 2 C-12 -15 12 -15 10 2 Q8 8 0 8 Q-8 8 -10 2Z' :
        'M-10 0 C-11 -15 11 -15 10 0 Q5 -5 -5 -4Z'} fill="#3C4452" />
      {endOn === 'supine' && <path d="M-2 -1 Q0 -5 2 -1 M-3 4 Q0 5 3 4" fill="none" stroke="#84736B" />}
    </g>;
  }
  const tilt = (Math.atan2(head.x - neck.x, neck.y - head.y) * 180) / Math.PI;
  const scale = 1.24;
  return (
    <g>
      <path
        d={`M${neck.x} ${neck.y} L${head.x} ${head.y}`}
        stroke="#827F82"
        strokeWidth="7.8"
        strokeLinecap="round"
      />
      <g
        transform={`translate(${head.x} ${head.y}) rotate(${tilt}) scale(${(facing ?? 1) * scale} ${scale})`}
      >
        {facing === undefined ? (
          <>
            <path
              d="M-8 -3 C-9 -14.5 9 -14.5 8 -3 Q10 -5 9 0 Q9 3 7.5 3
                 Q6.7 8.8 2 10.6 Q0 11.4 -2 10.6 Q-6.7 8.8 -7.5 3 Q-9 3 -9 0 Q-10 -5 -8 -3Z"
              fill="#BFACA2"
              stroke="#D1C2BA"
              strokeWidth=".65"
            />
            <path
              d="M-8.4 -.7 C-11.6 -15 11.6 -15 8.4 -.7 L7 -5 Q0 -7.8 -7 -5Z"
              fill="#353B47"
            />
            {[-1, 1].map((side) => (
              <g key={side} transform={`scale(${side} 1)`}>
                <path d="M2 -2 Q4 -3 6 -2" fill="none" stroke="#675C5B" strokeWidth=".75" />
                <ellipse cx="4" cy="-.4" rx="1.05" ry=".82" fill="#333844" />
              </g>
            ))}
            <path
              d="M0 0 L-.7 3 1 3 M-2 5.8 Q0 6.8 2 5.8"
              fill="none"
              stroke="#896E65"
              strokeWidth=".85"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            <path
              d="M-8 3 C-12.5 -12.5 5.8 -15.2 8 -5.8 L8 -2 10.4 1.6 8.2 2.4
                 Q8.8 3.9 7.4 4.6 Q7.8 8.6 3.8 9.8 L0 9.8 -5 6.8Z"
              fill="#BFACA2"
              stroke="#D1C2BA"
              strokeWidth=".65"
            />
            <path
              d="M-8 3.8 C-13.5 -12.5 2 -15.2 7 -8.8 L8 -5.8 Q4 -6.8 1 -5.8 L-2 -.2 -5 0 -5 4.8Z"
              fill="#353B47"
            />
            <path
              d="M-4 1 Q-6 -2 -6 1 Q-6 4 -4 4 M4 -2 Q6 -3 7 -2 M6 4.8 L7.8 4.8"
              fill="none"
              stroke="#886E67"
              strokeWidth=".75"
            />
            <circle cx="6.2" cy="-.5" r=".88" fill="#333844" />
          </>
        )}
      </g>
    </g>
  );
}

function HandGrip({
  elbow,
  hand,
  grip,
  role,
  dimmed = false,
  angleOverride,
}: {
  elbow: Point2D;
  hand: Point2D;
  grip: GripType;
  role: 'left' | 'right' | 'near' | 'far';
  dimmed?: boolean;
  angleOverride?: number;
}) {
  const angle = angleOverride ?? (Math.atan2(hand.y - elbow.y, hand.x - elbow.x) * 180) / Math.PI;
  const effectiveGrip: Exclude<GripType, 'mixed'> =
    grip === 'mixed' ? (role === 'left' || role === 'near' ? 'supinated' : 'pronated') : grip;

  const skinFill = dimmed ? '#736867' : '#C9B5AA';
  const palmFill = dimmed ? '#827674' : '#DECBC0';
  const lineStroke = dimmed ? '#4D4545' : '#6F5D55';
  const mirrorY = role === 'right' ? -1 : 1;

  return (
    <g
      data-part={`${role}-hand`}
      transform={`translate(${hand.x} ${hand.y}) rotate(${angle}) scale(1 ${mirrorY})`}
      opacity={dimmed ? 0.78 : 1}
    >
      {effectiveGrip === 'open' && (
        <>
          <ellipse cx="1.8" cy="0" rx="5.2" ry="3.2" fill={skinFill} stroke={lineStroke} strokeWidth="0.9" />
          <line x1="2.5" y1="-1.6" x2="6.2" y2="-1.6" stroke={lineStroke} strokeWidth="0.7" strokeLinecap="round" />
          <line x1="2.8" y1="0" x2="6.6" y2="0" stroke={lineStroke} strokeWidth="0.7" strokeLinecap="round" />
          <line x1="2.5" y1="1.6" x2="6.0" y2="1.6" stroke={lineStroke} strokeWidth="0.7" strokeLinecap="round" />
          <path d="M-1 -2.2 Q1.5 -4.4 3.4 -3.2" fill="none" stroke={skinFill} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}

      {effectiveGrip === 'pronated' && (
        <>
          {/* Dorsum of hand facing outward/upward, knuckles visible, thumb tucked medially */}
          <path d="M-4 -3 L1 -5 Q3 -5.4 4 -4 L5 -2.7 5.4 0 5 2.3 4 4 Q2 5 -1 4 L-4 2.4Z" fill={skinFill} stroke={lineStroke} />
          <path d="M-2 -1.8 L2 -3 M-2 .1 L2.6 -.4 M-2 2 L2.2 2.2" stroke={lineStroke} strokeWidth=".8" />
          {/* Subtle tucked thumb on inner edge */}
          <path d="M-1.5 3.6 Q1 5.2 2.8 4" fill="none" stroke={skinFill} strokeWidth="1.9" strokeLinecap="round" />
          <path d="M-1.5 3.6 Q1 5.2 2.8 4" fill="none" stroke={lineStroke} strokeWidth="0.65" strokeLinecap="round" />
        </>
      )}

      {effectiveGrip === 'supinated' && (
        <>
          {/* Palm & curled fingers facing outward/upward, thumb extended laterally */}
          <rect
            x="-3.4"
            y="-4.3"
            width="7.6"
            height="8.6"
            rx="2.8"
            fill={palmFill}
            stroke={lineStroke}
            strokeWidth="0.95"
          />
          {/* Curled finger segments wrapping over handle */}
          <rect x="0.2" y="-3.5" width="3.5" height="2.1" rx="0.9" fill={skinFill} stroke={lineStroke} strokeWidth="0.7" />
          <rect x="0.4" y="-1.1" width="3.7" height="2.2" rx="0.9" fill={skinFill} stroke={lineStroke} strokeWidth="0.7" />
          <rect x="0.2" y="1.4" width="3.5" height="2.1" rx="0.9" fill={skinFill} stroke={lineStroke} strokeWidth="0.7" />
          {/* Outward-pointing lateral thumb */}
          <path d="M-1.8 -3.6 Q0.5 -6.2 3.2 -4.8" fill="none" stroke={palmFill} strokeWidth="2.1" strokeLinecap="round" />
          <path d="M-1.8 -3.6 Q0.5 -6.2 3.2 -4.8" fill="none" stroke={lineStroke} strokeWidth="0.7" strokeLinecap="round" />
        </>
      )}

      {effectiveGrip === 'neutral' && (
        <>
          {/* Radial/thumb-up fist edge: prominent thumb along upper edge + wrapped fingers */}
          <path d="M-4 -2 Q-1 -3 3 -2.5 Q5.8 -2 5 1.5 L3.5 3.4 -3 3Z" fill={skinFill} stroke={lineStroke} strokeWidth="0.95" />
          {/* Wrapped finger lines on lower/side edge */}
          <path d="M-0.4 1.6 Q2.2 2.2 4 1.2" fill="none" stroke={lineStroke} strokeWidth="0.75" strokeLinecap="round" />
          <path d="M-0.2 3.1 Q2 3.6 3.5 2.7" fill="none" stroke={lineStroke} strokeWidth="0.75" strokeLinecap="round" />
          {/* Prominent thumb ridge along top/radial side */}
          <path
            d="M-2.2 -2.4 Q1.2 -5.0 4.5 -2.6"
            fill="none"
            stroke={palmFill}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M-2.2 -2.4 Q1.2 -5.0 4.5 -2.6"
            fill="none"
            stroke={lineStroke}
            strokeWidth="0.75"
            strokeLinecap="round"
          />
        </>
      )}
    </g>
  );
}

function CalfFoot({ ankle, toeX, front = false }: { ankle: Point2D; toeX: number; front?: boolean }) {
  // The forefoot stays on the step while the heel rises with the ankle.
  const heelY = ankle.y + 2;
  const outline = front
    ? `M${ankle.x - 3} ${heelY} q3 -3 6 0 L${toeX + 5} 184 q-1 4 -10 1Z`
    : `M${ankle.x - 3} ${heelY} q-2 -2 1 -6 l5 -1 Q${toeX - 5} 182 ${toeX + 2} 182 q4 2 1 4 L${toeX - 4} 186Z`;
  return <path d={outline} fill="#74839A" stroke="#BCC7D6" strokeWidth="1" />;
}

function ProfileFoot({ ankle, knee, facing, apparatus, far, ankleAngleDeg }: {
  ankle: Point2D; knee: Point2D; facing: number; apparatus: ApparatusPreset; far?: boolean; ankleAngleDeg?: number;
}) {
  const followsShin = ['seated-leg-curl', 'leg-extension', 'lying-leg-curl'].includes(apparatus);
  const angle = apparatus === 'leg-press-45'
    ? -131
    : followsShin
      ? Math.atan2(ankle.y - knee.y, (ankle.x - knee.x) * facing) * 180 / Math.PI - 90
      : ankleAngleDeg ?? 0;
  const direction = far && apparatus === 'bulgarian-bench' ? -1 : facing;
  return (
    <g transform={`translate(${ankle.x} ${ankle.y}) scale(${direction} 1) rotate(${angle})`}>
      <path d="M-3 -3 Q0 -5 3 -3 L6 -1 11 0 Q13 2 10 3 H-3 Q-5 2 -3 -3Z"
        fill={far ? '#353D50' : '#66748B'} stroke={far ? '#474F61' : '#B4C0D1'} strokeWidth=".9" />
    </g>
  );
}

function FrontFoot({ ankle, sole = false, dorsiflex = 0 }: { ankle: Point2D; sole?: boolean; dorsiflex?: number }) {
  const d = Math.max(0, Math.min(1, dorsiflex));
  const pathD = sole
    ? 'M-4.5 1 Q-6 -10 0 -11 Q6 -11 5 -2 L4 3 Q0 6 -4 3Z'
    : d > 0
      ? `M-4 ${(-3 - 3 * d).toFixed(1)} Q0 ${(-6 - 5.5 * d).toFixed(1)} 4 ${(-3 - 3 * d).toFixed(1)} L5.5 ${(0.5 - 2 * d).toFixed(1)} Q5 3 0 3 Q-6 3 -5 ${(0.5 - 2 * d).toFixed(1)}Z`
      : 'M-4 -3 Q0 -6 4 -3 L5.5 .5 Q5 3 0 3 Q-6 3 -5 .5Z';
  return (
    <g data-part="foot" transform={`translate(${ankle.x} ${ankle.y})`}>
      <path d={pathD}
        fill="#78879E" stroke="#C8D3E1" strokeWidth="1" />
      <path d="M-3.5 1.2 Q0 2.4 3.5 1.2" stroke="#404B60" strokeWidth="1" fill="none" />
    </g>
  );
}

function CableRope({ anchor, ring, hands }: { anchor: Point2D; ring: Point2D; hands: [Point2D, Point2D] }) {
  return <g data-part="rope">
    <line x1={anchor.x} y1={anchor.y} x2={ring.x} y2={ring.y} stroke="#A4B2C5" strokeWidth="1.9" />
    {hands.map((hand, index) => <g key={index}>
      <line x1={ring.x} y1={ring.y} x2={hand.x} y2={hand.y} stroke="#D6D3D1" strokeWidth="3.5" />
      <circle cx={hand.x} cy={hand.y} r="3.6" fill="#353D4B" stroke="#9AA8BB" />
    </g>)}
    <circle cx={ring.x} cy={ring.y} r="2.5" fill="#BAC6D6" stroke="#556071" />
  </g>;
}

function SharedDumbbell({ hand, profile, view }: { hand: Point2D; profile: SidePose; view: 'front' | 'side' }) {
  // Both palms cup the upper plate. The lower plate hangs behind the neck.
  const tilt = Math.max(-0.5, Math.min(0.5, (profile.nearHand.x - profile.nearElbow.x) / 48));
  const down = Math.sqrt(1 - tilt * tilt);
  const axis = view === 'side' ? { x: tilt, y: down, towardCamera: 0 } : { x: 0, y: down, towardCamera: tilt };
  const center = { x: hand.x + 8 * axis.x, y: hand.y + 8 * axis.y };
  return <ProjectedDumbbell hand={center} axis={axis} />;
}

function PallofOverhead({ pose, cfg, apparatus }: { pose: FrontPose; cfg: ApparatusConfig; apparatus: ApparatusPreset }) {
  const singleRight = cfg.cableHand === 'right';
  const singleLeft = cfg.cableHand === 'left';
  const hands = singleRight ? pose.rightHand : singleLeft ? pose.leftHand : midPoint(pose.leftHand, pose.rightHand);
  const anchor = { x: cfg.anchorX ?? 52, y: cfg.anchorY ?? 111 };
  const shoulders = midPoint(pose.leftShoulder, pose.rightShoulder);
  const towerX = anchor.x < 160 ? anchor.x - 21 : anchor.x - 4;
  if (apparatus === 'wall') {
    // Quina de parede/batente vista de cima: a face lateral toca o dorso da mão ativa
    // e começa à frente do ombro, para o braço colado ao tronco não encostar nela.
    const active = cfg.cableHand === 'left' ? pose.leftHand : pose.rightHand;
    const inward = cfg.cableHand === 'left' ? -1 : 1;
    const faceX = cfg.benchX ?? active.x + 5 * inward;
    const top = Math.max(28, active.y - 60);
    const bottom = Math.min(pose.rightShoulder.y, pose.leftShoulder.y) - 12;
    return (
      <g>
        <rect x={inward > 0 ? faceX : faceX - 16} y={top} width="16" height={bottom - top} rx="2" fill="#1B1F2A" stroke="#394052" strokeWidth="1.4" />
        {[pose.leftFoot, pose.rightFoot].map((foot, i) => (
          <ellipse key={i} cx={foot.x} cy={foot.y - 4} rx="5.2" ry="12" fill="#414B5F" stroke="#8390A6" />
        ))}
        <ellipse cx={shoulders.x} cy={shoulders.y + 1} rx="23" ry="12" fill="#4B566C" stroke="#8491A5" />
        {(['left', 'right'] as const).map((side) => <g key={side}>
          <Limb a={pose[`${side}Shoulder`]} b={pose[`${side}Elbow`]} width={9} fill="#485269" stroke="#939DB1" />
          <Limb a={pose[`${side}Elbow`]} b={pose[`${side}Hand`]} width={7.5} fill="#485269" stroke="#939DB1" />
        </g>)}
        <HandGrip elbow={pose.leftElbow} hand={pose.leftHand} grip="open" role="left" />
        <HandGrip elbow={pose.rightElbow} hand={pose.rightHand} grip="open" role="right" />
        <path d={`M${pose.head.x - 4} ${pose.head.y - 9} l4 -7 4 7Z`} fill="#C2AEA4" stroke="#AD998D" />
        <ellipse cx={pose.head.x} cy={pose.head.y} rx="12" ry="4.2" fill="#C2AEA4" />
        <ellipse cx={pose.head.x} cy={pose.head.y} rx="10.4" ry="11.8" fill="#414755" stroke="#9097A5" />
        <path d={`M${pose.head.x - 7} ${pose.head.y + 4} q-1 -9 6 -12`} fill="none" stroke="#646E80" strokeWidth="1.6" />
      </g>
    );
  }
  return (
    <g>
      <rect x={towerX} y={anchor.y - 30} width="25" height="60" rx="6" fill="#262E3D" stroke="#526078" />
      {[pose.leftFoot, pose.rightFoot].map((foot, i) => (
        <ellipse key={i} cx={foot.x} cy={foot.y - 4} rx="5.2" ry="12" fill="#414B5F" stroke="#8390A6" />
      ))}
      <ellipse cx={shoulders.x} cy={shoulders.y + 1} rx="23" ry="12" fill="#4B566C" stroke="#8491A5" />
      {(['left', 'right'] as const).map((side) => <g key={side}>
        <Limb a={pose[`${side}Shoulder`]} b={pose[`${side}Elbow`]} width={9} fill="#485269" stroke="#939DB1" />
        <Limb a={pose[`${side}Elbow`]} b={pose[`${side}Hand`]} width={7.5} fill="#485269" stroke="#939DB1" />
      </g>)}
      <path d={`M${anchor.x} ${anchor.y} L${hands.x + (anchor.x < hands.x ? -6 : 6)} ${hands.y}`} fill="none" stroke="#B0BBCE" strokeWidth="2" />
      <circle cx={anchor.x} cy={anchor.y} r="4.5" fill="#93A2B6" />
      {singleRight || singleLeft ? (
        <rect x={hands.x - 2.5} y={hands.y - 6} width="5" height="12" rx="2" fill="#E4EBF4" stroke="#18181B" strokeWidth="1" />
      ) : (
        <path d={`M${hands.x - 7} ${hands.y} h14`} stroke="#E4EBF4" strokeWidth="4" strokeLinecap="round" />
      )}
      <HandGrip elbow={pose.leftElbow} hand={pose.leftHand} grip={singleRight ? 'open' : 'neutral'} role="left" />
      <HandGrip elbow={pose.rightElbow} hand={pose.rightHand} grip="neutral" role="right" />
      <path d={`M${pose.head.x - 4} ${pose.head.y - 9} l4 -7 4 7Z`} fill="#C2AEA4" stroke="#AD998D" />
      <ellipse cx={pose.head.x} cy={pose.head.y} rx="12" ry="4.2" fill="#C2AEA4" />
      <ellipse cx={pose.head.x} cy={pose.head.y} rx="10.4" ry="11.8" fill="#414755" stroke="#9097A5" />
      <path d={`M${pose.head.x - 7} ${pose.head.y + 4} q-1 -9 6 -12`} fill="none" stroke="#646E80" strokeWidth="1.6" />
    </g>
  );
}

function PeckDeckArm({ hand, pivot, near }: { hand: Point2D; pivot: Point2D; near?: boolean }) {
  return (
    <g data-part={near ? 'near-lever' : 'far-lever'}>
      <path d={`M ${pivot.x} ${pivot.y} L ${hand.x} ${pivot.y + 3} V ${hand.y + 8}`}
        fill="none" stroke={near ? '#77859D' : '#41495F'} strokeWidth={near ? 3.6 : 2.8} strokeLinejoin="round" />
      <rect x={hand.x - 2.8} y={hand.y - 10} width="5.6" height="20" rx="2.8" fill="#667389" />
      <circle cx={pivot.x} cy={pivot.y} r="3.3" fill="#A6B4C8" />
    </g>
  );
}

function DipMachineArm({ hand, pivot, near }: { hand: Point2D; pivot: Point2D; near?: boolean }) {
  return (
    <g data-part={near ? 'near-lever' : 'far-lever'}>
      <line
        x1={pivot.x}
        y1={pivot.y}
        x2={hand.x}
        y2={hand.y}
        stroke={near ? '#77859D' : '#41495F'}
        strokeWidth={near ? 3.8 : 2.8}
        strokeLinecap="round"
      />
      <rect
        x={hand.x - 2.5}
        y={hand.y - 6.5}
        width="5"
        height="13"
        rx="2"
        fill={near ? '#E2E8F0' : '#64748B'}
        stroke="#18181B"
        strokeWidth="1"
      />
      <circle cx={pivot.x} cy={pivot.y} r="4.5" fill="#7A869E" stroke="none" />
      <circle cx={pivot.x} cy={pivot.y} r="1.8" fill="#CBD5E1" stroke="none" />
    </g>
  );
}

function peckDeckPivot(cfg: ApparatusConfig) {
  return { x: cfg.pivotX ?? (cfg.padX === undefined ? 138 : (cfg.seatX ?? 116) + 16), y: cfg.pivotY ?? 44 };
}

function rollerContact(pose: SidePose, posterior: boolean): Point2D {
  const dx = pose.nearFoot.x - pose.nearKnee.x;
  const dy = pose.nearFoot.y - pose.nearKnee.y;
  const length = Math.hypot(dx, dy) || 1;
  const normal = posterior ? 7 : -7;
  return {
    x: pose.nearFoot.x - (6 * dx + normal * dy) / length,
    y: pose.nearFoot.y + (normal * dx - 6 * dy) / length,
  };
}

function renderSideApparatus(
  preset: ApparatusPreset,
  pose: SidePose,
  viewSpec: SideViewSpec
) {
  const cfg = viewSpec.apparatusConfig ?? {};
  switch (preset) {
    case 'none':
      return null;
    case 'mat':
      return (
        <rect
          x="42"
          y="181"
          width="236"
          height="9"
          rx="4.5"
          fill="#1D222D"
          stroke="#353E52"
          strokeWidth="1.2"
        />
      );
    case 'flat-bench': {
      const bx = cfg.benchX ?? 66;
      const by = cfg.benchY ?? 144;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <line x1={bx + 22} y1={by + 10} x2={bx + 22} y2="190" strokeWidth="4" strokeLinecap="round" />
          <line x1={bx + 128} y1={by + 10} x2={bx + 128} y2="190" strokeWidth="4" strokeLinecap="round" />
          <rect x={bx} y={by} width="144" height="10" rx="5" fill="#232836" />
        </g>
      );
    }
    case 'incline-bench': {
      const bx = viewSpec.start.hip.x - 12;
      const by = cfg.benchY ?? 144;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <line x1={bx + 10} y1={by + 4} x2={bx - 16} y2="190" strokeWidth="4" strokeLinecap="round" />
          <line x1={bx + 42} y1={by + 10} x2={bx + 48} y2="190" strokeWidth="4" strokeLinecap="round" />
          {/* Encosto inclinado */}
          <line
            x1={viewSpec.start.neck.x - 12}
            y1={viewSpec.start.neck.y + 2}
            x2={bx + 12}
            y2={by + 4}
            stroke="#232836"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <line
            x1={viewSpec.start.neck.x - 12}
            y1={viewSpec.start.neck.y + 2}
            x2={bx + 12}
            y2={by + 4}
            stroke="#3E465C"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          {/* Assento */}
          <rect x={bx + 8} y={by + 2} width="46" height="9" rx="4" fill="#232836" />
        </g>
      );
    }
    case 'chest-press-machine': {
      const sx = cfg.seatX ?? 108;
      const sy = cfg.seatY ?? 144;
      const px = cfg.pivotX ?? 138;
      const py = cfg.pivotY ?? 44;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={sx - 16} y="76" width="12" height="114" rx="4" fill="#1B1F2A" />
          <line x1={px} y1={py} x2="230" y2={py} strokeWidth="6" />
          <rect x="218" y="42" width="20" height="148" rx="4" fill="#1B1F2A" />
          {cfg.inclineBack ? (
            <>
              <line
                x1={viewSpec.start.neck.x - 10}
                y1={viewSpec.start.neck.y + 4}
                x2={sx + 8}
                y2={sy + 4}
                stroke="#252B3B"
                strokeWidth="11"
                strokeLinecap="round"
              />
              <line
                x1={viewSpec.start.neck.x - 10}
                y1={viewSpec.start.neck.y + 4}
                x2={sx + 8}
                y2={sy + 4}
                stroke="#3E465C"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </>
          ) : (
            <rect x={sx - 6} y={sy - 60} width="10" height="62" rx="4" fill="#252B3B" />
          )}
          <rect x={sx} y={sy} width="46" height="10" rx="4" fill="#252B3B" />
          <line x1={sx + 18} y1={sy + 10} x2={sx + 18} y2="190" strokeWidth="4" />
          <line
            x1={px}
            y1={py}
            x2={pose.nearHand.x}
            y2={pose.nearHand.y}
            stroke="#59637D"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx={px} cy={py} r="4.5" fill="#7A869E" stroke="none" />
          <circle cx={px} cy={py} r="1.8" fill="#CBD5E1" stroke="none" />
        </g>
      );
    }
    case 'peck-deck': {
      const hasFrontChestPad = cfg.padX !== undefined;
      const sx = cfg.seatX ?? 116;
      const sy = cfg.seatY ?? 140;
      const { x: px, y: py } = peckDeckPivot(cfg);
      const seatLeft = hasFrontChestPad ? sx - 22 : sx;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          {/* Coluna estrutural e topo */}
          <rect
            x={hasFrontChestPad ? (cfg.padX ?? sx + 12) + 8 : sx - 18}
            y="36"
            width="14"
            height="154"
            rx="4"
            fill="#1B1F2A"
          />
          <rect
            x={hasFrontChestPad ? px - 6 : sx - 12}
            y="36"
            width="54"
            height="8"
            rx="3"
            fill="#1B1F2A"
          />
          {/* Encosto traseiro (crucifixo) ou apoio frontal de peito (voador invertido) */}
          {hasFrontChestPad ? (
            <rect
              x={(cfg.padX ?? sx + 12) - 4}
              y={(cfg.padY ?? sy - 36) - 28}
              width="10"
              height="56"
              rx="4"
              fill="#252B3B"
            />
          ) : (
            <rect x={sx - 4} y={sy - 64} width="10" height="64" rx="4" fill="#252B3B" />
          )}
          {/* Assento */}
          <rect x={seatLeft} y={sy} width="46" height="10" rx="4" fill="#252B3B" />
          <line x1={seatLeft + 22} y1={sy + 10} x2={seatLeft + 22} y2="190" strokeWidth="4" />
          <PeckDeckArm hand={pose.farHand} pivot={{ x: px, y: py }} />
          <circle cx={px} cy={py} r="4.5" fill="#7A869E" stroke="none" />
          <circle cx={px} cy={py} r="1.8" fill="#CBD5E1" stroke="none" />
        </g>
      );
    }
    case 'dual-cable-high': {
      const ax = cfg.anchorX ?? 82;
      const ay = cfg.anchorY ?? 36;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect
            x={ax < 160 ? ax - 14 : ax + 2}
            y="22"
            width="14"
            height="168"
            rx="4"
            fill="#1B1F2A"
          />
          <circle cx={ax} cy={ay} r="4.5" fill="#6B7280" stroke="none" />
          <line
            x1={ax}
            y1={ay}
            x2={pose.farHand.x}
            y2={pose.farHand.y}
            stroke="#64748B"
            strokeWidth="1.5"
            opacity="0.7"
          />
          <line
            x1={ax}
            y1={ay}
            x2={pose.nearHand.x}
            y2={pose.nearHand.y}
            stroke="#94A3B8"
            strokeWidth="1.8"
          />
        </g>
      );
    }
    case 'lat-pulldown': {
      const ax = cfg.anchorX ?? Math.round((pose.nearHand.x + pose.farHand.x) / 2);
      const ay = cfg.anchorY ?? 24;
      const sx = cfg.seatX ?? 140;
      const sy = cfg.seatY ?? 140;
      const seatLeft = sx - 22;
      const towerX = ax < 160 ? 52 : 244;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          {/* Torre + braço superior */}
          <rect x={towerX} y="18" width="14" height="172" rx="4" fill="#1B1F2A" />
          <line
            x1={towerX + 7}
            y1="22"
            x2={ax}
            y2={ay}
            stroke="#252B3B"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <circle cx={ax} cy={ay} r="4.5" fill="#6B7280" stroke="none" />
          {/* Cabo até as mãos */}
          <line
            x1={ax}
            y1={ay}
            x2={pose.nearHand.x}
            y2={pose.nearHand.y}
            stroke="#94A3B8"
            strokeWidth="1.8"
          />
          {/* Assento e apoio de coxas */}
          <rect x={seatLeft} y={sy} width="48" height="10" rx="4" fill="#252B3B" />
          <line x1={sx} y1={sy + 10} x2={sx} y2="190" strokeWidth="4" />
          <rect x={cfg.padX ?? sx + 22} y={cfg.padY ?? sy - 14} width="20" height="8" rx="4" fill="#475569" />
        </g>
      );
    }
    case 'shoulder-press-machine': {
      const sx = cfg.seatX ?? 132;
      const sy = cfg.seatY ?? 144;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={sx - 16} y="48" width="12" height="142" rx="4" fill="#1B1F2A" />
          <rect x={sx - 4} y={sy - 62} width="10" height="64" rx="4" fill="#252B3B" />
          <rect x={sx} y={sy} width="44" height="10" rx="4" fill="#252B3B" />
          <line x1={sx + 18} y1={sy + 10} x2={sx + 18} y2="190" strokeWidth="4" />
          {/* Braço articulado até a mão */}
          <line x1={sx + 80} y1="65" x2={sx + 80} y2="190" strokeWidth="5" />
          <line
            x1={sx + 80}
            y1="65"
            x2={pose.nearHand.x}
            y2={pose.nearHand.y}
            stroke="#59637D"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx={pose.nearHand.x} cy={pose.nearHand.y} r="4.2" fill="#9CA3AF" stroke="none" />
        </g>
      );
    }
    case 'chest-supported-row':
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <line x1="126" y1="152" x2="120" y2="190" strokeWidth="4" />
          <line x1="162" y1="146" x2="202" y2="190" strokeWidth="4" />
          {/* Apoio de peito inclinado */}
          <line
            x1="184"
            y1="101"
            x2="162"
            y2="146"
            stroke="#252B3B"
            strokeWidth="12"
            strokeLinecap="round"
          />
          {/* Assento */}
          <rect x="126" y="144" width="44" height="10" rx="4" fill="#252B3B" />
          {viewSpec.load === 'none' && (
            <line x1={cfg.pivotX ?? 252} y1={cfg.pivotY ?? 72} x2={cfg.pivotX ?? 252} y2="190" strokeWidth="5" />
          )}
          {viewSpec.load === 'none' && (
            <line
              x1={cfg.pivotX ?? 252}
              y1={cfg.pivotY ?? 72}
              x2={pose.nearHand.x}
              y2={pose.nearHand.y}
              stroke="#59637D"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          )}
        </g>
      );
    case 'seated-cable-row': {
      const ax = cfg.anchorX ?? 52;
      const ay = cfg.anchorY ?? 134;
      const targets = resolveSideCableTargets(pose, cfg);
      return (
        <g stroke="#394052" strokeWidth="1.4">
          {/* Torre de polia e apoio de pé */}
          <rect x="38" y="34" width="16" height="156" rx="4" fill="#1B1F2A" />
          <line x1="78" y1="146" x2="88" y2="188" stroke="#4B5368" strokeWidth="6" strokeLinecap="round" />
          {/* Banco comprido */}
          <rect x="148" y="158" width="66" height="10" rx="4" fill="#252B3B" />
          <line x1="162" y1="168" x2="162" y2="190" strokeWidth="4" />
          <line x1="202" y1="168" x2="202" y2="190" strokeWidth="4" />
          <circle cx={ax} cy={ay} r="4.5" fill="#6B7280" stroke="none" />
          {targets.map((pt, idx) => (
            <line
              key={idx}
              x1={ax}
              y1={ay}
              x2={pt.x}
              y2={pt.y}
              stroke="#94A3B8"
              strokeWidth="1.8"
            />
          ))}
        </g>
      );
    }
    case 'cable-single': {
      const ax = cfg.anchorX ?? 234;
      const ay = cfg.anchorY ?? 28;
      const footAnchor = cfg.cableFoot
        ? pose[cfg.cableFoot === 'far' ? 'farFoot' : 'nearFoot']
        : null;
      const targets = viewSpec.load === 'rope' || footAnchor ? [] : resolveSideCableTargets(pose, cfg);
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect
            x={ax < 160 ? ax - 14 : ax + 2}
            y="22"
            width="14"
            height="168"
            rx="4"
            fill="#1B1F2A"
          />
          <circle cx={ax} cy={ay} r="4.5" fill="#6B7280" stroke="none" />
          {footAnchor && (
            <>
              <line
                x1={ax}
                y1={ay}
                x2={footAnchor.x}
                y2={footAnchor.y - 3}
                stroke="#94A3B8"
                strokeWidth="1.8"
              />
              <circle cx={footAnchor.x} cy={footAnchor.y - 3} r="4.2" fill="#475569" stroke="#CBD5E1" strokeWidth="1.2" />
            </>
          )}
          {targets.map((pt, idx) => (
            <line
              key={idx}
              x1={ax}
              y1={ay}
              x2={pt.x}
              y2={pt.y}
              stroke="#94A3B8"
              strokeWidth="1.8"
            />
          ))}
        </g>
      );
    }
    case 'preacher-bench':
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <line x1="112" y1="150" x2="108" y2="190" strokeWidth="4" />
          <line x1="160" y1="126" x2="182" y2="190" strokeWidth="4" />
          <rect x="98" y="144" width="44" height="9" rx="4" fill="#252B3B" />
          {/* Almofada Scott inclinada */}
          <line
            x1="132"
            y1="106"
            x2="160"
            y2="127"
            stroke="#252B3B"
            strokeWidth="12"
            strokeLinecap="round"
          />
        </g>
      );
    case 'leg-press-45': {
      const foot = pose.nearFoot;
      const dx = 18;
      const dy = 18;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <line x1="142" y1="168" x2="256" y2="54" stroke="#2D3343" strokeWidth="5" strokeLinecap="round" />
          <line x1="70" y1="152" x2="64" y2="190" strokeWidth="4" />
          <line x1="138" y1="172" x2="142" y2="190" strokeWidth="4" />
          <line x1="56" y1="120" x2="106" y2="168" stroke="#252B3B" strokeWidth="11" strokeLinecap="round" />
          <rect x="104" y="164" width="42" height="10" rx="4" fill="#252B3B" />
          <line
            x1={foot.x - dx + 10}
            y1={foot.y - dy - 4}
            x2={foot.x + dx + 6}
            y2={foot.y + dy + 6}
            stroke="#64748B"
            strokeWidth="7"
            strokeLinecap="round"
          />
        </g>
      );
    }
    case 'bulgarian-bench': {
      const bx = cfg.benchX ?? 66;
      const by = cfg.benchY ?? 148;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={bx} y={by} width="46" height="10" rx="4" fill="#252B3B" />
          <line x1={bx + 10} y1={by + 10} x2={bx + 10} y2="190" strokeWidth="4" />
          <line x1={bx + 38} y1={by + 10} x2={bx + 38} y2="190" strokeWidth="4" />
        </g>
      );
    }
    case 'leg-extension': {
      const roller = rollerContact(pose, false);
      const px = cfg.pivotX ?? 166;
      const py = cfg.pivotY ?? 144;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="98" y="80" width="10" height="62" rx="4" fill="#252B3B" />
          <rect x="102" y="142" width="66" height="10" rx="4" fill="#252B3B" />
          <line x1="112" y1="152" x2="112" y2="190" strokeWidth="4" />
          <line x1="164" y1="152" x2="164" y2="190" strokeWidth="4" />
          <line
            x1={px}
            y1={py}
            x2={roller.x}
            y2={roller.y}
            stroke="#59637D"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx={px} cy={py} r="4.5" fill="#7A869E" stroke="none" />
          <circle cx={px} cy={py} r="1.8" fill="#CBD5E1" stroke="none" />
          <circle cx={roller.x} cy={roller.y} r="6.5" fill="#475569" />
        </g>
      );
    }
    case 'seated-leg-curl': {
      const roller = rollerContact(pose, true);
      const px = cfg.pivotX ?? 168;
      const py = cfg.pivotY ?? 144;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="98" y="80" width="10" height="62" rx="4" fill="#252B3B" />
          <rect x="102" y="142" width="66" height="10" rx="4" fill="#252B3B" />
          <line x1="112" y1="152" x2="112" y2="190" strokeWidth="4" />
          <line x1="164" y1="152" x2="164" y2="190" strokeWidth="4" />
          <rect x="148" y="128" width="22" height="8" rx="4" fill="#475569" />
          <line
            x1={px}
            y1={py}
            x2={roller.x}
            y2={roller.y}
            stroke="#59637D"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx={px} cy={py} r="4.5" fill="#7A869E" stroke="none" />
          <circle cx={px} cy={py} r="1.8" fill="#CBD5E1" stroke="none" />
          <circle cx={roller.x} cy={roller.y} r="6.5" fill="#475569" />
        </g>
      );
    }
    case 'lying-leg-curl': {
      const roller = rollerContact(pose, false);
      const px = cfg.pivotX ?? 194;
      const py = cfg.pivotY ?? 138;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="78" y="138" width="122" height="10" rx="4" fill="#252B3B" />
          <line x1="92" y1="148" x2="90" y2="190" strokeWidth="4" />
          <line x1="186" y1="148" x2="188" y2="190" strokeWidth="4" />
          <line
            x1={px}
            y1={py}
            x2={roller.x}
            y2={roller.y}
            stroke="#59637D"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx={px} cy={py} r="4.5" fill="#7A869E" stroke="none" />
          <circle cx={px} cy={py} r="1.8" fill="#CBD5E1" stroke="none" />
          <circle cx={roller.x} cy={roller.y} r="6.5" fill="#475569" />
        </g>
      );
    }
    case 'hip-thrust-bench': {
      const bx = cfg.benchX ?? 82;
      const by = cfg.benchY ?? 136;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={bx} y={by} width="48" height="12" rx="4" fill="#252B3B" />
          <line x1={bx + 10} y1={by + 12} x2={bx + 6} y2="190" strokeWidth="4" />
          <line x1={bx + 38} y1={by + 12} x2={bx + 40} y2="190" strokeWidth="4" />
        </g>
      );
    }
    case 'hip-abductor': {
      const sx = cfg.seatX ?? 108;
      const sy = cfg.seatY ?? 136;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={sx - 6} y={sy - 66} width="10" height="66" rx="4" fill="#252B3B" />
          <rect x={sx} y={sy} width="52" height="10" rx="4" fill="#252B3B" />
          <line x1={sx + 10} y1={sy + 10} x2={sx + 10} y2="190" strokeWidth="4" />
          <line x1={sx + 44} y1={sy + 10} x2={sx + 44} y2="190" strokeWidth="4" />
          {/* Apoio externo na coxa */}
          <rect
            x={pose.nearKnee.x - 10}
            y={pose.nearKnee.y - 8}
            width="16"
            height="10"
            rx="4"
            fill="#475569"
          />
          <line
            x1={sx + 44}
            y1={sy + 6}
            x2={pose.nearKnee.x - 2}
            y2={pose.nearKnee.y - 3}
            stroke="#59637D"
            strokeWidth="3"
          />
        </g>
      );
    }
    case 'hip-adductor': {
      const sx = cfg.seatX ?? 108;
      const sy = cfg.seatY ?? 136;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={sx - 6} y={sy - 66} width="10" height="66" rx="4" fill="#252B3B" />
          <rect x={sx} y={sy} width="52" height="10" rx="4" fill="#252B3B" />
          <line x1={sx + 10} y1={sy + 10} x2={sx + 10} y2="190" strokeWidth="4" />
          <line x1={sx + 44} y1={sy + 10} x2={sx + 44} y2="190" strokeWidth="4" />
          {/* Apoio interno na face medial da coxa */}
          <rect
            x={pose.nearKnee.x - 12}
            y={pose.nearKnee.y - 5}
            width="16"
            height="10"
            rx="4"
            fill="#3B4559"
            stroke="#94A3B8"
            strokeDasharray="2.5 2"
          />
          <line
            x1={sx + 44}
            y1={sy + 6}
            x2={pose.nearKnee.x - 4}
            y2={pose.nearKnee.y}
            stroke="#59637D"
            strokeWidth="3"
          />
        </g>
      );
    }
    case 'seated-calf':
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="102" y="140" width="44" height="10" rx="4" fill="#252B3B" />
          <line x1="112" y1="150" x2="112" y2="190" strokeWidth="4" />
          <rect x="178" y="186" width="20" height="8" rx="3" fill="#334155" />
          <rect
            x={pose.nearKnee.x - 10}
            y={pose.nearKnee.y - 12}
            width="22"
            height="9"
            rx="4"
            fill="#475569"
          />
          <line
            x1="152"
            y1="190"
            x2={pose.nearKnee.x}
            y2={pose.nearKnee.y - 8}
            stroke="#59637D"
            strokeWidth="3.2"
          />
        </g>
      );
    case 'standing-calf':
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="166" y="186" width="20" height="8" rx="3" fill="#334155" />
          <rect x="128" y="42" width="12" height="148" rx="4" fill="#1B1F2A" />
          <rect
            x={pose.shoulder.x - 10}
            y={pose.shoulder.y - 14}
            width="22"
            height="9"
            rx="4"
            fill="#475569"
          />
        </g>
      );
    case 'pullup-bar': {
      const ax = cfg.anchorX ?? 160;
      const ay = cfg.anchorY ?? 26;
      const postX = cfg.benchX ?? 206;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={postX} y="20" width="10" height="170" rx="4" fill="#1B1F2A" />
          <line x1={ax} y1={ay} x2={postX + 5} y2={ay} stroke="#2C3446" strokeWidth="5.5" strokeLinecap="round" />
          <circle cx={ax} cy={ay} r="4.2" fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" />
        </g>
      );
    }
    case 'dip-machine': {
      const sx = cfg.seatX ?? 116;
      const sy = cfg.seatY ?? 140;
      const px = cfg.pivotX ?? 102;
      const py = cfg.pivotY ?? 94;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={px - 6} y="56" width="12" height="134" rx="4" fill="#1B1F2A" />
          <rect x={sx - 6} y={sy - 60} width="10" height="62" rx="4" fill="#252B3B" />
          <rect x={sx} y={sy} width="46" height="10" rx="4" fill="#252B3B" />
          <line x1={sx + 20} y1={sy + 10} x2={sx + 20} y2="190" strokeWidth="4" />
          <DipMachineArm hand={pose.farHand} pivot={{ x: px, y: py }} />
        </g>
      );
    }
    case 'step-box': {
      const bx = cfg.benchX ?? 142;
      const by = cfg.benchY ?? 150;
      const bw = cfg.boxWidth ?? 52;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={bx} y={by} width={bw} height={Math.max(10, 190 - by)} rx="4" fill="#232836" />
          <rect x={bx - 2} y={by} width={bw + 4} height="8" rx="3" fill="#323A4F" />
        </g>
      );
    }
    case 'single-calf-step': {
      const bx = cfg.benchX ?? 146;
      const by = cfg.benchY ?? 182;
      const rx = cfg.anchorX ?? 198;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={bx} y={by} width="32" height={Math.max(6, 190 - by)} rx="3" fill="#334155" />
          <rect x={rx} y="78" width="8" height="112" rx="3" fill="#1B1F2A" />
          <line x1={rx - 10} y1="78" x2={rx + 4} y2="78" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
        </g>
      );
    }
    case 'wall': {
      const wx = cfg.benchX ?? 118;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={wx} y="20" width="10" height="170" rx="2" fill="#1B1F2A" />
          {[32, 52, 72, 92, 112, 132, 152, 172].map((hy) => (
            <line
              key={hy}
              x1={wx + 2}
              y1={hy}
              x2={wx + 8}
              y2={hy - 6}
              stroke="#2D3548"
              strokeWidth="1.1"
            />
          ))}
        </g>
      );
    }
    case 'spanish-strap': {
      const ax = cfg.anchorX ?? 220;
      const strapY = pose.nearKnee.y + 1;
      const kneeBackX = pose.nearKnee.x - 5;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={ax} y="100" width="12" height="90" rx="4" fill="#1B1F2A" />
          <rect x={ax - 3} y={strapY - 5} width="18" height="10" rx="3" fill="#2A3244" />
          <line
            x1={kneeBackX}
            y1={strapY}
            x2={ax}
            y2={strapY}
            stroke="#94A3B8"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d={`M ${kneeBackX + 2} ${strapY - 5} Q ${kneeBackX - 4} ${strapY} ${kneeBackX + 2} ${strapY + 5}`}
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>
      );
    }
    case 'treadmill': {
      return (
        <g stroke="#394052" strokeWidth="1.4">
          {/* Base no chão y=190 e deck inclinado */}
          <polygon points="94,185 224,181 224,190 94,190" fill="#1B1F2A" />
          <polygon points="90,180 218,174 222,180 92,185" fill="#252B3B" />
          {/* Carenagem frontal do motor */}
          <path d="M 202 170 L 224 173 L 226 190 L 200 190 Z" fill="#1B1F2A" />
          {/* Coluna inclinada do painel e corrimão */}
          <line x1="215" y1="175" x2="200" y2="78" stroke="#252B3B" strokeWidth="7" strokeLinecap="round" />
          <line x1="215" y1="175" x2="200" y2="78" stroke="#394052" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="203" y1="98" x2="174" y2="104" stroke="#475569" strokeWidth="4" strokeLinecap="round" />
          {/* Console / visor */}
          <path d="M 190 73 L 214 82 L 210 88 L 186 79 Z" fill="#252B3B" />
          <line x1="193" y1="75" x2="209" y2="81" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    }
    case 'stationary-bike': {
      const px = cfg.pivotX ?? 152;
      const py = cfg.pivotY ?? 164;
      const sx = cfg.seatX ?? pose.hip.x;
      const sy = cfg.seatY ?? pose.hip.y + 4;
      const hx = cfg.anchorX ?? pose.nearHand.x;
      const hy = cfg.anchorY ?? pose.nearHand.y + 2;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          {/* Base no chão y=190 */}
          <rect x="108" y="185" width="96" height="5" rx="2.5" fill="#1B1F2A" />
          {/* Estrutura principal, canote do selim e coluna do guidão */}
          <line x1="126" y1="185" x2={px} y2={py} stroke="#252B3B" strokeWidth="5.5" strokeLinecap="round" />
          <line x1={px} y1={py} x2="188" y2="185" stroke="#252B3B" strokeWidth="5.5" strokeLinecap="round" />
          <line x1={px} y1={py} x2={sx} y2={sy + 4} stroke="#394052" strokeWidth="4.5" strokeLinecap="round" />
          <line x1="182" y1="174" x2={hx - 4} y2={hy + 3} stroke="#252B3B" strokeWidth="5.5" strokeLinecap="round" />
          <line x1={hx - 4} y1={hy + 3} x2={hx + 2} y2={hy} stroke="#475569" strokeWidth="4" strokeLinecap="round" />
          {/* Selim sob o quadril */}
          <rect x={sx - 11} y={sy} width="22" height="6" rx="3" fill="#252B3B" />
          {/* Roda de inércia / pedivela central discreta */}
          <circle cx={px + 22} cy={py - 4} r="14" fill="#1B1F2A" stroke="#394052" strokeWidth="1.6" />
          <circle cx={px} cy={py} r="7" fill="#252B3B" stroke="#475569" strokeWidth="1.3" />
          <line x1={px} y1={py} x2={pose.farFoot.x} y2={pose.farFoot.y} stroke="#394052" strokeWidth="2.6" strokeLinecap="round" />
          <line x1={px} y1={py} x2={pose.nearFoot.x} y2={pose.nearFoot.y} stroke="#475569" strokeWidth="3" strokeLinecap="round" />
          <rect x={pose.farFoot.x - 5} y={pose.farFoot.y + 1} width="10" height="3.5" rx="1.5" fill="#394052" />
          <rect x={pose.nearFoot.x - 5} y={pose.nearFoot.y + 1} width="10" height="3.5" rx="1.5" fill="#475569" />
        </g>
      );
    }
    default: {
      const _exhaustive: never = preset;
      return _exhaustive;
    }
  }
}

function renderFrontApparatus(
  preset: ApparatusPreset,
  pose: FrontPose,
  viewSpec: FrontViewSpec,
  exerciseId: string
) {
  const cfg = viewSpec.apparatusConfig ?? {};
  switch (preset) {
    case 'none':
      return null;
    case 'mat':
      return (
        <rect
          x="42"
          y="181"
          width="236"
          height="9"
          rx="4.5"
          fill="#1D222D"
          stroke="#353E52"
          strokeWidth="1.2"
        />
      );
    case 'flat-bench': {
      const bx = cfg.benchX ?? 160;
      const by = cfg.benchY ?? 145;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={bx - 18} y={by} width="36" height="9" rx="4" fill="#252B3B" />
          <line x1={bx} y1={by + 9} x2={bx} y2="190" strokeWidth="4" />
        </g>
      );
    }
    case 'incline-bench': {
      const bx = cfg.benchX ?? 160;
      const by = cfg.benchY ?? 146;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={bx - 16} y="68" width="32" height="74" rx="6" fill="#252B3B" />
          <rect x={bx - 22} y={by - 4} width="44" height="10" rx="4" fill="#252B3B" />
          <line x1={bx} y1={by + 6} x2={bx} y2="190" strokeWidth="4" />
        </g>
      );
    }
    case 'chest-press-machine': {
      const sx = cfg.seatX ?? 160;
      const sy = cfg.seatY ?? 136;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          {/* Estrutura lateral e encosto */}
          <rect x="78" y="34" width="12" height="156" rx="4" fill="#1B1F2A" />
          <rect x="230" y="34" width="12" height="156" rx="4" fill="#1B1F2A" />
          <rect x={sx - 18} y="64" width="36" height="72" rx="6" fill="#252B3B" />
          <rect x={sx - 24} y={sy} width="48" height="10" rx="4" fill="#252B3B" />
          <line x1={sx} y1={sy + 10} x2={sx} y2="190" strokeWidth="4" />
          {/* Alavancas convergentes até as mãos */}
          <line
            x1="90"
            y1="52"
            x2={pose.leftHand.x}
            y2={pose.leftHand.y}
            stroke="#59637D"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <line
            x1="230"
            y1="52"
            x2={pose.rightHand.x}
            y2={pose.rightHand.y}
            stroke="#59637D"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <rect x={pose.leftHand.x - 8} y={pose.leftHand.y - 2.5} width="16" height="5" rx="2" fill="#475569" />
          <rect x={pose.rightHand.x - 8} y={pose.rightHand.y - 2.5} width="16" height="5" rx="2" fill="#475569" />
        </g>
      );
    }
    case 'peck-deck':
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <path d="M160 138 V44 M134 44 H186" stroke="#394052" strokeWidth="6" fill="none" />
          <rect x="142" y="62" width="36" height="76" rx="6" fill="#252B3B" />
          <rect x="136" y="136" width="48" height="10" rx="4" fill="#252B3B" />
          <line x1="160" y1="146" x2="160" y2="190" strokeWidth="4" />
          {[pose.leftHand, pose.rightHand].map((hand, i) => (
            <path key={i} d={`M ${i ? 182 : 138} 44 L ${hand.x} 48 V ${hand.y}`}
              fill="none" stroke="#64718A" strokeWidth="3.2" strokeLinejoin="round" />
          ))}
          <rect
            x={pose.leftHand.x - 3}
            y={pose.leftHand.y - 10}
            width="6"
            height="20"
            rx="3"
            fill="#475569"
          />
          <rect
            x={pose.rightHand.x - 3}
            y={pose.rightHand.y - 10}
            width="6"
            height="20"
            rx="3"
            fill="#475569"
          />
        </g>
      );
    case 'dual-cable-high': {
      const ay = cfg.anchorY ?? 36;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="34" y="22" width="14" height="168" rx="4" fill="#1B1F2A" />
          <rect x="272" y="22" width="14" height="168" rx="4" fill="#1B1F2A" />
          <circle cx="48" cy={ay} r="4.5" fill="#6B7280" stroke="none" />
          <circle cx="272" cy={ay} r="4.5" fill="#6B7280" stroke="none" />
          <line x1="48" y1={ay} x2={pose.leftHand.x} y2={pose.leftHand.y} stroke="#94A3B8" strokeWidth="1.7" />
          <line x1="272" y1={ay} x2={pose.rightHand.x} y2={pose.rightHand.y} stroke="#94A3B8" strokeWidth="1.7" />
        </g>
      );
    }
    case 'lat-pulldown': {
      const centerBar = midPoint(pose.leftHand, pose.rightHand);
      const ax = cfg.anchorX ?? 160;
      const ay = cfg.anchorY ?? 24;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="76" y="16" width="168" height="8" rx="3" fill="#1B1F2A" />
          <line x1={ax} y1={ay} x2={centerBar.x} y2={centerBar.y} stroke="#94A3B8" strokeWidth="1.8" />
          <rect x="136" y="140" width="48" height="10" rx="4" fill="#252B3B" />
          <rect x="130" y="128" width="60" height="8" rx="4" fill="#475569" />
          <line x1="160" y1="150" x2="160" y2="190" strokeWidth="4" />
        </g>
      );
    }
    case 'chest-supported-row': {
      const sx = cfg.seatX ?? 160;
      const sy = cfg.seatY ?? 138;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={sx - 24} y={sy} width="48" height="10" rx="4" fill="#252B3B" />
          <line x1={sx - 12} y1={sy + 10} x2={sx - 16} y2="190" strokeWidth="4" />
          <line x1={sx + 12} y1={sy + 10} x2={sx + 16} y2="190" strokeWidth="4" />
          {viewSpec.load === 'none' && (
            <>
              <line
                x1="104"
                y1={cfg.pivotY ?? 48}
                x2={pose.leftHand.x}
                y2={pose.leftHand.y}
                stroke="#59637D"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <line
                x1="216"
                y1={cfg.pivotY ?? 48}
                x2={pose.rightHand.x}
                y2={pose.rightHand.y}
                stroke="#59637D"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </>
          )}
        </g>
      );
    }
    case 'seated-cable-row': {
      const ax = cfg.anchorX ?? 160;
      const ay = cfg.anchorY ?? 126;
      const targets =
        cfg.cableHand === 'left'
          ? [pose.leftHand]
          : cfg.cableHand === 'right'
            ? [pose.rightHand]
            : [midPoint(pose.leftHand, pose.rightHand)];
      return (
        <g stroke="#394052" strokeWidth="1.4">
          {/* Banco e apoios de pé */}
          <rect x="136" y="140" width="48" height="11" rx="4" fill="#252B3B" />
          <line x1="160" y1="151" x2="160" y2="190" strokeWidth="4" />
          <rect x="122" y="178" width="22" height="8" rx="3" fill="#334155" />
          <rect x="176" y="178" width="22" height="8" rx="3" fill="#334155" />
          {/* Roldana frontal + cabo */}
          <circle cx={ax} cy={ay} r="5.5" fill="#1B1F2A" stroke="#64748B" strokeWidth="1.5" />
          <circle cx={ax} cy={ay} r="2" fill="#94A3B8" stroke="none" />
          {targets.map((pt, idx) => (
            <line
              key={idx}
              x1={ax}
              y1={ay}
              x2={pt.x}
              y2={pt.y}
              stroke="#94A3B8"
              strokeWidth="1.8"
            />
          ))}
        </g>
      );
    }
    case 'cable-single': {
      const ax = cfg.anchorX ?? 52;
      const ay = cfg.anchorY ?? 112;
      const isCenteredTower = Math.abs(ax - 160) < 16;
      const towerX = isCenteredTower ? ax - 7 : ax < 160 ? ax - 14 : ax + 2;
      const footAnchor = cfg.cableFoot
        ? pose[cfg.cableFoot === 'left' ? 'leftFoot' : 'rightFoot']
        : null;
      const targets = viewSpec.load === 'rope' || exerciseId === 'ex-pallof-press' || footAnchor
        ? [] : resolveFrontCableTargets(pose, cfg, exerciseId, ax, ay);
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect
            x={towerX}
            y="22"
            width="14"
            height="168"
            rx="4"
            fill="#1B1F2A"
          />
          <circle cx={ax} cy={ay} r="4.5" fill="#6B7280" stroke="none" />
          {footAnchor && (
            <>
              <line
                x1={ax}
                y1={ay}
                x2={footAnchor.x}
                y2={footAnchor.y - 3}
                stroke="#94A3B8"
                strokeWidth="1.7"
              />
              <circle cx={footAnchor.x} cy={footAnchor.y - 3} r="4.2" fill="#475569" stroke="#CBD5E1" strokeWidth="1.2" />
            </>
          )}
          {targets.map((pt, idx) => (
            <line
              key={idx}
              x1={ax}
              y1={ay}
              x2={pt.x}
              y2={pt.y}
              stroke="#94A3B8"
              strokeWidth="1.7"
            />
          ))}
        </g>
      );
    }
    case 'shoulder-press-machine': {
      const sx = cfg.seatX ?? 160;
      const sy = cfg.seatY ?? 138;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="82" y="32" width="12" height="158" rx="4" fill="#1B1F2A" />
          <rect x="226" y="32" width="12" height="158" rx="4" fill="#1B1F2A" />
          <rect x={sx - 18} y="68" width="36" height="68" rx="6" fill="#252B3B" />
          <rect x={sx - 24} y={sy} width="48" height="10" rx="4" fill="#252B3B" />
          <line x1={sx} y1={sy + 10} x2={sx} y2="190" strokeWidth="4" />
          {/* Alavancas laterais ligadas às mãos */}
          <line
            x1="94"
            y1={pose.leftHand.y}
            x2={pose.leftHand.x}
            y2={pose.leftHand.y}
            stroke="#59637D"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <line
            x1="226"
            y1={pose.rightHand.y}
            x2={pose.rightHand.x}
            y2={pose.rightHand.y}
            stroke="#59637D"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
        </g>
      );
    }
    case 'preacher-bench': {
      const bx = cfg.benchX ?? 160;
      const by = cfg.benchY ?? 104;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          {/* Assento atrás */}
          <rect x={bx - 24} y="142" width="48" height="10" rx="4" fill="#1F2432" />
          {/* Almofada larga Scott */}
          <rect x={bx - 46} y={by} width="92" height="28" rx="7" fill="#252B3B" />
          <line x1={bx - 30} y1={by + 28} x2={bx - 34} y2="190" strokeWidth="4" />
          <line x1={bx + 30} y1={by + 28} x2={bx + 34} y2="190" strokeWidth="4" />
        </g>
      );
    }
    case 'leg-press-45':
      return (
        <g stroke="#394052" strokeWidth="1.4">
          {/* Trilhos laterais e encosto ficam atrás do corpo; plataforma móvel vai em primeiro plano */}
          <rect x="78" y="34" width="10" height="156" rx="4" fill="#1B1F2A" />
          <rect x="232" y="34" width="10" height="156" rx="4" fill="#1B1F2A" />
          <rect x="132" y="88" width="56" height="68" rx="7" fill="#252B3B" />
        </g>
      );
    case 'bulgarian-bench': {
      const bx = cfg.benchX ?? 160;
      const by = cfg.benchY ?? 150;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={bx - 36} y={by} width="72" height="10" rx="4" fill="#252B3B" />
          <line x1={bx - 26} y1={by + 10} x2={bx - 26} y2="190" strokeWidth="4" />
          <line x1={bx + 26} y1={by + 10} x2={bx + 26} y2="190" strokeWidth="4" />
        </g>
      );
    }
    case 'leg-extension': {
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="140" y="62" width="40" height="66" rx="6" fill="#252B3B" />
          <rect x="130" y="128" width="60" height="10" rx="4" fill="#252B3B" />
          <line x1="142" y1="138" x2="142" y2="190" strokeWidth="4" />
          <line x1="178" y1="138" x2="178" y2="190" strokeWidth="4" />

        </g>
      );
    }
    case 'seated-leg-curl': {
      const rollerY = (pose.leftFoot.y + pose.rightFoot.y) / 2 + 2;
      const leftX = Math.min(pose.leftFoot.x, pose.rightFoot.x) - 18;
      const rightX = Math.max(pose.leftFoot.x, pose.rightFoot.x) + 18;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="140" y="62" width="40" height="66" rx="6" fill="#252B3B" />
          <rect x="130" y="128" width="60" height="10" rx="4" fill="#252B3B" />
          <line x1="142" y1="138" x2="142" y2="190" strokeWidth="4" />
          <line x1="178" y1="138" x2="178" y2="190" strokeWidth="4" />
          <rect x="123" y="188" width="74" height="5" rx="2" fill="#374256" />
          {/* Rolo posterior nos tornozelos */}
          <rect
            x={leftX}
            y={rollerY - 5}
            width={Math.max(44, rightX - leftX)}
            height="10"
            rx="5"
            fill="#475569"
          />
        </g>
      );
    }
    case 'lying-leg-curl': {
      const rollerY = (pose.leftFoot.y + pose.rightFoot.y) / 2 - 4;
      const leftX = Math.min(pose.leftFoot.x, pose.rightFoot.x) - 18;
      const rightX = Math.max(pose.leftFoot.x, pose.rightFoot.x) + 18;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="124" y="132" width="72" height="14" rx="5" fill="#252B3B" />
          <line x1="134" y1="146" x2="132" y2="190" strokeWidth="4" />
          <line x1="186" y1="146" x2="188" y2="190" strokeWidth="4" />
          <rect
            x={leftX}
            y={rollerY - 5}
            width={Math.max(44, rightX - leftX)}
            height="10"
            rx="5"
            fill="#475569"
          />
        </g>
      );
    }
    case 'hip-thrust-bench': {
      const bx = cfg.benchX ?? 160;
      const by = cfg.benchY ?? 108;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={bx - 56} y={by} width="112" height="16" rx="5" fill="#252B3B" />
          <line x1={bx - 46} y1={by + 16} x2={bx - 46} y2="190" strokeWidth="4" />
          <line x1={bx + 46} y1={by + 16} x2={bx + 46} y2="190" strokeWidth="4" />
        </g>
      );
    }
    case 'hip-abductor':
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="142" y="64" width="36" height="68" rx="6" fill="#252B3B" />
          <rect x="136" y="130" width="48" height="10" rx="4" fill="#252B3B" />
          <line x1="160" y1="140" x2="160" y2="190" strokeWidth="4" />
          {[pose.leftFoot, pose.rightFoot].map((foot, i) => (
            <path key={i} d={`M160 152 L${foot.x} ${foot.y + 5} h${i ? 8 : -8}`} stroke="#5A687D" strokeWidth="4" fill="none" />
          ))}
          <rect
            x={pose.leftKnee.x - 10}
            y={pose.leftKnee.y - 12}
            width="7"
            height="24"
            rx="3"
            fill="#475569"
          />
          <rect
            x={pose.rightKnee.x + 3}
            y={pose.rightKnee.y - 12}
            width="7"
            height="24"
            rx="3"
            fill="#475569"
          />
        </g>
      );
    case 'hip-adductor':
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="142" y="64" width="36" height="68" rx="6" fill="#252B3B" />
          <rect x="136" y="130" width="48" height="10" rx="4" fill="#252B3B" />
          <line x1="160" y1="140" x2="160" y2="190" strokeWidth="4" />
          {[pose.leftFoot, pose.rightFoot].map((foot, i) => (
            <path key={i} d={`M160 152 L${foot.x} ${foot.y + 5} h${i ? 8 : -8}`} stroke="#5A687D" strokeWidth="4" fill="none" />
          ))}
          <rect
            x={pose.leftKnee.x + 4}
            y={pose.leftKnee.y - 12}
            width="7"
            height="24"
            rx="3"
            fill="#475569"
          />
          <rect
            x={pose.rightKnee.x - 11}
            y={pose.rightKnee.y - 12}
            width="7"
            height="24"
            rx="3"
            fill="#475569"
          />
        </g>
      );
    case 'seated-calf':
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="132" y="134" width="56" height="10" rx="4" fill="#252B3B" />
          <line x1="160" y1="144" x2="160" y2="190" strokeWidth="4" />
          {/* Degrau de apoio dos pés */}
          <rect x="122" y="186" width="76" height="9" rx="3" fill="#334155" />
          {/* Almofadas sobre os joelhos */}
          <rect x={pose.leftKnee.x - 11} y={pose.leftKnee.y - 13} width="22" height="9" rx="4" fill="#475569" />
          <rect x={pose.rightKnee.x - 11} y={pose.rightKnee.y - 13} width="22" height="9" rx="4" fill="#475569" />
          <line
            x1={pose.leftKnee.x}
            y1={pose.leftKnee.y - 9}
            x2={pose.rightKnee.x}
            y2={pose.rightKnee.y - 9}
            stroke="#59637D"
            strokeWidth="3.2"
          />
        </g>
      );
    case 'standing-calf':
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="108" y="34" width="10" height="156" rx="4" fill="#1B1F2A" />
          <rect x="202" y="34" width="10" height="156" rx="4" fill="#1B1F2A" />
          <rect x="122" y="186" width="76" height="9" rx="3" fill="#334155" />
          {/* Apoios de ombro */}
          <rect
            x={pose.leftShoulder.x - 9}
            y={pose.leftShoulder.y - 13}
            width="18"
            height="9"
            rx="4"
            fill="#475569"
          />
          <rect
            x={pose.rightShoulder.x - 9}
            y={pose.rightShoulder.y - 13}
            width="18"
            height="9"
            rx="4"
            fill="#475569"
          />
          <line
            x1={pose.leftShoulder.x}
            y1={pose.leftShoulder.y - 9}
            x2={pose.rightShoulder.x}
            y2={pose.rightShoulder.y - 9}
            stroke="#59637D"
            strokeWidth="3.2"
          />
        </g>
      );
    case 'pullup-bar': {
      const ay = cfg.anchorY ?? 26;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="64" y="20" width="12" height="170" rx="4" fill="#1B1F2A" />
          <rect x="244" y="20" width="12" height="170" rx="4" fill="#1B1F2A" />
          <line x1="68" y1={ay} x2="252" y2={ay} stroke="#CBD5E1" strokeWidth="5" strokeLinecap="round" />
        </g>
      );
    }
    case 'dip-machine': {
      const sx = cfg.seatX ?? 160;
      const sy = cfg.seatY ?? 138;
      const py = cfg.pivotY ?? 98;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="82" y="42" width="12" height="148" rx="4" fill="#1B1F2A" />
          <rect x="226" y="42" width="12" height="148" rx="4" fill="#1B1F2A" />
          <rect x={sx - 18} y="68" width="36" height="68" rx="6" fill="#252B3B" />
          <rect x={sx - 24} y={sy} width="48" height="10" rx="4" fill="#252B3B" />
          <line x1={sx} y1={sy + 10} x2={sx} y2="190" strokeWidth="4" />
          <line x1="94" y1={py} x2={pose.leftHand.x} y2={pose.leftHand.y} stroke="#59637D" strokeWidth="3.4" strokeLinecap="round" />
          <line x1="226" y1={py} x2={pose.rightHand.x} y2={pose.rightHand.y} stroke="#59637D" strokeWidth="3.4" strokeLinecap="round" />
          <rect x={pose.leftHand.x - 2.5} y={pose.leftHand.y - 6.5} width="5" height="13" rx="2" fill="#E2E8F0" stroke="#18181B" strokeWidth="1" />
          <rect x={pose.rightHand.x - 2.5} y={pose.rightHand.y - 6.5} width="5" height="13" rx="2" fill="#E2E8F0" stroke="#18181B" strokeWidth="1" />
        </g>
      );
    }
    case 'step-box': {
      const bx = cfg.benchX ?? 160;
      const by = cfg.benchY ?? 150;
      const bw = cfg.boxWidth ?? 86;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x={bx - bw / 2} y={by} width={bw} height={Math.max(10, 190 - by)} rx="4" fill="#232836" />
          <rect x={bx - bw / 2 - 2} y={by} width={bw + 4} height="8" rx="3" fill="#323A4F" />
        </g>
      );
    }
    case 'single-calf-step': {
      const by = cfg.benchY ?? 182;
      const rx = cfg.anchorX ?? 108;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="156" y={by} width="34" height={Math.max(6, 190 - by)} rx="3" fill="#334155" />
          <rect x={rx} y="78" width="8" height="112" rx="3" fill="#1B1F2A" />
          <line x1={rx} y1="78" x2={rx + 14} y2="78" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
        </g>
      );
    }
    case 'wall': {
      const wx = cfg.benchX ?? 68;
      const ww = cfg.boxWidth ?? 184;
      return (
        <g stroke="#2C3344" strokeWidth="1.2">
          <rect x={wx} y="24" width={ww} height="166" rx="3" fill="#141821" />
          <line x1={wx} y1="183" x2={wx + ww} y2="183" stroke="#283042" strokeWidth="1.4" />
        </g>
      );
    }
    case 'spanish-strap': {
      const strapY = (pose.leftKnee.y + pose.rightKnee.y) / 2 + 1;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          <rect x="90" y="102" width="10" height="88" rx="3.5" fill="#1B1F2A" />
          <rect x="220" y="102" width="10" height="88" rx="3.5" fill="#1B1F2A" />
          <line
            x1="100"
            y1={strapY}
            x2="220"
            y2={strapY}
            stroke="#94A3B8"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <rect x={pose.leftKnee.x - 8} y={strapY - 4} width="16" height="8" rx="3" fill="#475569" stroke="#CBD5E1" strokeWidth="1" />
          <rect x={pose.rightKnee.x - 8} y={strapY - 4} width="16" height="8" rx="3" fill="#475569" stroke="#CBD5E1" strokeWidth="1" />
        </g>
      );
    }
    case 'treadmill': {
      return (
        <g stroke="#394052" strokeWidth="1.4">
          {/* Base no chão y=190 e deck sob os pés */}
          <rect x="120" y="182" width="80" height="8" rx="3" fill="#1B1F2A" />
          <rect x="124" y="177" width="72" height="6" rx="2.5" fill="#252B3B" />
          {/* Colunas laterais, corrimãos frontais e barra do console (abaixo do rosto/peito) */}
          <rect x="108" y="88" width="9" height="102" rx="3.5" fill="#1B1F2A" />
          <rect x="203" y="88" width="9" height="102" rx="3.5" fill="#1B1F2A" />
          <line x1="112" y1="98" x2="128" y2="104" stroke="#475569" strokeWidth="4" strokeLinecap="round" />
          <line x1="208" y1="98" x2="192" y2="104" stroke="#475569" strokeWidth="4" strokeLinecap="round" />
          <rect x="114" y="88" width="92" height="7" rx="3" fill="#252B3B" />
        </g>
      );
    }
    case 'stationary-bike': {
      const hipMidFront = midPoint(pose.leftHip, pose.rightHip);
      const barY = (pose.leftHand.y + pose.rightHand.y) / 2 + 2;
      return (
        <g stroke="#394052" strokeWidth="1.4">
          {/* Base estabilizadora no chão y=190 */}
          <rect x="122" y="185" width="76" height="5" rx="2.5" fill="#1B1F2A" />
          {/* Quadro central e carenagem discreta da roda */}
          <rect x="153" y="114" width="14" height="72" rx="4" fill="#1B1F2A" />
          <rect x="155" y="142" width="10" height="36" rx="4" fill="#252B3B" />
          {/* Selim sob o quadril */}
          <rect x="145" y={hipMidFront.y + 1} width="30" height="7" rx="3.5" fill="#252B3B" />
          {/* Pedais acompanhando os pés */}
          <line x1="160" y1="164" x2={pose.leftFoot.x} y2={pose.leftFoot.y + 2} stroke="#475569" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="160" y1="164" x2={pose.rightFoot.x} y2={pose.rightFoot.y + 2} stroke="#475569" strokeWidth="2.6" strokeLinecap="round" />
          <rect x={pose.leftFoot.x - 7} y={pose.leftFoot.y + 1} width="14" height="4" rx="2" fill="#475569" />
          <rect x={pose.rightFoot.x - 7} y={pose.rightFoot.y + 1} width="14" height="4" rx="2" fill="#475569" />
          {/* Guidão e visor central discreto sob as mãos */}
          <rect x="152" y={barY - 11} width="16" height="9" rx="2.5" fill="#252B3B" />
          <line x1={pose.leftHand.x - 5} y1={barY} x2={pose.rightHand.x + 5} y2={barY} stroke="#475569" strokeWidth="4.2" strokeLinecap="round" />
        </g>
      );
    }
    default: {
      const _exhaustive: never = preset;
      return _exhaustive;
    }
  }
}

function renderSideLoad(load: LoadStyle, pose: SidePose, viewSpec: SideViewSpec) {
  const cfg = viewSpec.apparatusConfig ?? {};
  const isNeutral = viewSpec.grip === 'neutral';

  switch (load) {
    case 'none':
      return null;
    case 'dumbbell-shared':
    case 'dumbbell-shared-front':
    case 'dumbbells':
    case 'dumbbell-near':
      return null; // Drawn together with the gripping hand at its own depth.
    case 'bar-wide': {
      return (
        <g>
          <line
            x1={pose.farHand.x}
            y1={pose.farHand.y}
            x2={pose.nearHand.x}
            y2={pose.nearHand.y}
            stroke="#CBD5E1"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </g>
      );
    }
    case 'v-bar':
      return (
        <g>
          <path
            d={`M ${pose.nearHand.x - 6} ${pose.nearHand.y - 6} L ${pose.nearHand.x + 2} ${pose.nearHand.y} L ${pose.nearHand.x - 6} ${pose.nearHand.y + 6}`}
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            x={pose.nearHand.x - 2.5}
            y={pose.nearHand.y - 7}
            width="5"
            height="14"
            rx="2"
            fill="#E2E8F0"
            stroke="#18181B"
            strokeWidth="1"
          />
        </g>
      );
    case 'rope':
      return null; // Ring and both branches are projected together.
    case 'cable-handle': {
      const targets =
        viewSpec.apparatus === 'dual-cable-high' || cfg.cableHand === 'both'
          ? [pose.farHand, pose.nearHand]
          : resolveSideCableTargets(pose, cfg);
      return (
        <g>
          {targets.map((pt, idx) => (
            <g key={idx} opacity={targets.length > 1 && idx === 0 ? 0.65 : 1}>
              <polygon
                points={`${pt.x - 6},${pt.y - 5} ${pt.x + 4},${pt.y} ${pt.x - 6},${pt.y + 5}`}
                fill="none"
                stroke="#94A3B8"
                strokeWidth="1.4"
              />
              {isNeutral ? (
                <rect x={pt.x - 2} y={pt.y - 6.5} width="4" height="13" rx="1.8" fill="#E5E7EB" stroke="#18181B" strokeWidth="1" />
              ) : (
                <rect x={pt.x - 6} y={pt.y - 2} width="12" height="4" rx="1.8" fill="#E5E7EB" stroke="#18181B" strokeWidth="1" />
              )}
            </g>
          ))}
        </g>
      );
    }
    case 'hip-barbell':
      return (
        <g>
          <circle
            cx={pose.hip.x + 2}
            cy={pose.hip.y - 8}
            r="12"
            fill="#2B3140"
            stroke="#E5E7EB"
            strokeWidth="2"
          />
          <circle cx={pose.hip.x + 2} cy={pose.hip.y - 8} r="5.5" fill="#1E2330" stroke="#64748B" strokeWidth="1" />
          <circle cx={pose.hip.x + 2} cy={pose.hip.y - 8} r="2.6" fill="#E5E7EB" />
        </g>
      );
    default: {
      const _exhaustive: never = load;
      return _exhaustive;
    }
  }
}

function renderFrontLoad(
  load: LoadStyle,
  pose: FrontPose,
  viewSpec: FrontViewSpec,
  exerciseId: string
) {
  const grip = viewSpec.grip;
  const cfg = viewSpec.apparatusConfig ?? {};
  const isNeutral = grip === 'neutral';

  switch (load) {
    case 'none':
      return null;
    case 'dumbbell-shared':
    case 'dumbbell-shared-front':
    case 'dumbbells':
    case 'dumbbell-near':
      return null; // Drawn together with the gripping hand at its own depth.
    case 'bar-wide': {
      const dx = pose.rightHand.x - pose.leftHand.x;
      const dy = pose.rightHand.y - pose.leftHand.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const x1 = pose.leftHand.x - ux * 20;
      const y1 = pose.leftHand.y - uy * 20;
      const x2 = pose.rightHand.x + ux * 20;
      const y2 = pose.rightHand.y + uy * 20;
      return (
        <g>
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="#E5E7EB"
            strokeWidth="4.4"
            strokeLinecap="round"
          />
          <circle cx={x1} cy={y1} r="2.6" fill="#94A3B8" />
          <circle cx={x2} cy={y2} r="2.6" fill="#94A3B8" />
        </g>
      );
    }
    case 'v-bar': {
      const apex = midPoint(pose.leftHand, pose.rightHand);
      return (
        <g>
          <path
            d={`M ${pose.leftHand.x} ${pose.leftHand.y} L ${apex.x} ${apex.y - 10} L ${pose.rightHand.x} ${pose.rightHand.y}`}
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x={pose.leftHand.x - 2.5} y={pose.leftHand.y - 6.5} width="5" height="13" rx="2" fill="#E2E8F0" stroke="#18181B" strokeWidth="1" />
          <rect x={pose.rightHand.x - 2.5} y={pose.rightHand.y - 6.5} width="5" height="13" rx="2" fill="#E2E8F0" stroke="#18181B" strokeWidth="1" />
        </g>
      );
    }
    case 'rope':
      return null; // Ring and both branches are projected together.
    case 'cable-handle': {
      let targets: Point2D[] = [pose.leftHand, pose.rightHand];
      if (viewSpec.apparatus === 'cable-single') {
        const ax = cfg.anchorX ?? 52;
        const ay = cfg.anchorY ?? 112;
        targets = resolveFrontCableTargets(pose, cfg, exerciseId, ax, ay);
      } else if (viewSpec.apparatus === 'seated-cable-row') {
        if (cfg.cableHand === 'left') targets = [pose.leftHand];
        else if (cfg.cableHand === 'right') targets = [pose.rightHand];
      }
      return (
        <g>
          {targets.map((pt, idx) => (
            <g key={idx}>
              {isNeutral ? (
                <rect x={pt.x - 2.2} y={pt.y - 6.5} width="4.4" height="13" rx="2" fill="#E5E7EB" stroke="#18181B" strokeWidth="1" />
              ) : (
                <rect x={pt.x - 6.5} y={pt.y - 2.2} width="13" height="4.4" rx="2" fill="#E5E7EB" stroke="#18181B" strokeWidth="1" />
              )}
            </g>
          ))}
        </g>
      );
    }
    case 'hip-barbell': {
      const hipMid = midPoint(pose.leftHip, pose.rightHip);
      const y = hipMid.y - 4;
      return (
        <g>
          <line x1="88" y1={y} x2="232" y2={y} stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
          {/* Almofada central sobre o quadril */}
          <rect x={hipMid.x - 24} y={y - 5.5} width="48" height="11" rx="5" fill="#334155" stroke="#64748B" strokeWidth="1.2" />
          {/* Anilhas laterais */}
          <rect x="82" y={y - 16} width="9" height="32" rx="2.5" fill="#2A303E" stroke="#E2E8F0" strokeWidth="1.2" />
          <rect x="229" y={y - 16} width="9" height="32" rx="2.5" fill="#2A303E" stroke="#E2E8F0" strokeWidth="1.2" />
        </g>
      );
    }
    default: {
      const _exhaustive: never = load;
      return _exhaustive;
    }
  }
}

export function ExerciseExecutionScene({
  spec,
  view,
  progress,
  label,
  compact = false,
}: ExerciseExecutionSceneProps) {
  const arrowId = useId();
  const activeView: AnimationView = view ?? spec.defaultView;
  const activeSet = new Set<ActiveBodyRegion>(spec.activeHighlights);
  const isDualCalf = spec.side.apparatus === 'seated-calf' || spec.side.apparatus === 'standing-calf';
  const isSingleCalf = spec.side.apparatus === 'single-calf-step';
  const highlightOpacity = 0.52 + 0.43 * progress;
  const { side: profile, front } = executionPose(spec, progress);
  const wristRad = spec.side.wristAngleDeg
    ? (interpolateScalar(spec.side.wristAngleDeg, progress) * Math.PI) / 180
    : 0;
  const ankleDeg = spec.side.ankleAngleDeg
    ? interpolateScalar(spec.side.ankleAngleDeg, progress)
    : undefined;
  const dorsiflexNorm = ankleDeg !== undefined ? Math.max(0, Math.min(1, -ankleDeg / 28)) : 0;
  const archOffset = spec.side.spineArch ? interpolateScalar(spec.side.spineArch, progress) : 0;

  function drawHand(role: 'near' | 'far' | 'left' | 'right', elbow: Point2D, hand: Point2D) {
    const inProfile = role === 'near' || role === 'far';
    const viewSpec = inProfile ? spec.side : spec.front;
    let handOrigin = elbow;
    let handPos = hand;
    if (spec.side.wristAngleDeg) {
      if (inProfile) {
        const forearmAngle = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
        const targetAngle = forearmAngle + wristRad;
        handOrigin = hand;
        handPos = { x: hand.x + 7.5 * Math.cos(targetAngle), y: hand.y + 7.5 * Math.sin(targetAngle) };
      } else {
        handOrigin = hand;
        handPos = { x: hand.x, y: hand.y + 7.5 * Math.sin(wristRad) };
      }
    }
    const loaded = viewSpec.load === 'dumbbells' || (viewSpec.load === 'dumbbell-near' &&
      (role === 'near' || role === (viewSpec.apparatusConfig?.cableHand ?? 'right')));
    let handAngleOverride: number | undefined;
    if (!inProfile && activeView === 'front') {
      if (viewSpec.load === 'bar-wide') {
        handAngleOverride =
          (Math.atan2(front.rightHand.y - front.leftHand.y, front.rightHand.x - front.leftHand.x) * 180) / Math.PI - 90;
      } else if (loaded && (viewSpec.grip === 'supinated' || viewSpec.grip === 'pronated')) {
        handAngleOverride = -90;
      } else if (
        viewSpec.load === 'cable-handle' &&
        viewSpec.grip === 'neutral' &&
        spec.topReplacesSide &&
        (!spec.activeSide || spec.activeSide === role)
      ) {
        handAngleOverride = role === 'right' ? 180 : 0;
      } else if (loaded && viewSpec.grip === 'neutral' && spec.exerciseId === 'ex-rosca-martelo') {
        handAngleOverride = role === 'right' ? 180 : 0;
      }
    }
    const grip = (
      <>
        {spec.side.wristAngleDeg && (
          <line
            x1={hand.x}
            y1={hand.y}
            x2={handPos.x}
            y2={handPos.y}
            stroke={role === 'far' ? '#736867' : '#C9B5AA'}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
        )}
        <HandGrip
          elbow={handOrigin}
          hand={handPos}
          grip={viewSpec.grip}
          role={role}
          dimmed={role === 'far'}
          angleOverride={handAngleOverride}
        />
      </>
    );
    if (!loaded) return grip;
    const limb = role === 'far' || role === 'left' ? 'far' : 'near';
    const axis = dumbbellAxis(spec, activeView, profile[`${limb}Elbow`], profile[`${limb}Hand`]);
    return <ProjectedDumbbell hand={handPos} axis={axis} dimmed={role === 'far'}>{grip}</ProjectedDumbbell>;
  }

  if (activeView === 'side') {
    const viewSpec = spec.side;
    const pose = profile;
    const faceDir = pose.faceDir ?? 1;
    const upperArm = subSegment(pose.shoulder, pose.nearElbow, 0.15, 0.85);
    const forearmSeg = subSegment(pose.nearElbow, pose.nearHand, 0.12, 0.72);
    const betweenLegs = Boolean(spec.loadBetweenLegs);

    const sideNearArmLoad = (
      <>
        {viewSpec.apparatus === 'peck-deck' && <PeckDeckArm hand={pose.nearHand} pivot={peckDeckPivot(viewSpec.apparatusConfig ?? {})} near />}
        {viewSpec.apparatus === 'dip-machine' && (
          <DipMachineArm
            hand={pose.nearHand}
            pivot={{ x: viewSpec.apparatusConfig?.pivotX ?? 102, y: viewSpec.apparatusConfig?.pivotY ?? 94 }}
            near
          />
        )}
        {viewSpec.load === 'rope' && <CableRope
          anchor={{ x: viewSpec.apparatusConfig?.anchorX ?? 234, y: viewSpec.apparatusConfig?.anchorY ?? 28 }}
          ring={ropeRing(spec, profile, front).side} hands={[pose.farHand, pose.nearHand]} />}
        {renderSideLoad(viewSpec.load, pose, viewSpec)}
        {viewSpec.load === 'dumbbell-shared' && <SharedDumbbell hand={midPoint(pose.farHand, pose.nearHand)} profile={profile} view="side" />}
        {viewSpec.load === 'dumbbell-shared-front' && (
          <ProjectedDumbbell hand={midPoint(pose.farHand, pose.nearHand)} axis={{ x: 0, y: 1, towardCamera: 0 }} />
        )}
        {drawHand('near', pose.nearElbow, pose.nearHand)}
      </>
    );

    const sideForearm = (
      <>
        <Limb
          a={pose.nearElbow}
          b={pose.nearHand}
          width={7.8}
          fill="#434960"
          stroke="#8B93B0"
          highlight={activeSet.has('forearms')}
          highlightOpacity={highlightOpacity}
        />
        {activeSet.has('forearms') && (
          <line
            x1={forearmSeg[0].x}
            y1={forearmSeg[0].y}
            x2={forearmSeg[1].x}
            y2={forearmSeg[1].y}
            stroke={ACTIVE_FILL}
            strokeOpacity={highlightOpacity}
            strokeWidth="4.6"
            strokeLinecap="round"
          />
        )}
      </>
    );

    return (
      <div className="relative rounded-2xl bg-[#101014] border border-[#24242E] overflow-hidden">
        {label && (
          <div className="px-2.5 py-1.5 bg-[#14141A] border-b border-[#22222C] text-[0.7rem] font-semibold text-[#D1D5DB]">
            {label}
          </div>
        )}
        <svg
          viewBox="0 0 320 220"
          className={`w-full ${compact ? 'h-40' : 'h-52 sm:h-56'} block select-none`}
          role="img"
          aria-label={label ? `${label} (vista lateral)` : 'Ilustração lateral de execução do exercício'}
        >
          <defs>
            <marker
              id={arrowId}
              viewBox="0 0 10 10"
              refX="7"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill="#84CC16" />
            </marker>
          </defs>

          {/* Solo sutil */}
          <line x1="20" y1="190" x2="300" y2="190" stroke="#262834" strokeWidth="2" />

          {/* Aparelho */}
          {renderSideApparatus(viewSpec.apparatus, pose, viewSpec)}

          {/* Membros distantes (profundidade) */}
          <Limb a={pose.hip} b={pose.farKnee} width={11} fill="#252836" stroke="#181A22" />
          <Limb a={pose.farKnee} b={pose.farFoot} width={8.5} fill="#252836" stroke="#181A22" />
          {isDualCalf ? <CalfFoot ankle={pose.farFoot} toeX={viewSpec.start.farFoot.x + 14} /> :
            <ProfileFoot ankle={pose.farFoot} knee={pose.farKnee} facing={faceDir} apparatus={viewSpec.apparatus} far ankleAngleDeg={ankleDeg} />}
          <Limb a={pose.shoulder} b={pose.farElbow} width={8.5} fill="#252836" stroke="#181A22" />
          <Limb a={pose.farElbow} b={pose.farHand} width={7} fill="#252836" stroke="#181A22" />
          {drawHand('far', pose.farElbow, pose.farHand)}

          {/* Se a carga passa entre as pernas, antebraço/mão/carga vão atrás da perna próxima */}
          {betweenLegs && (
            <>
              {sideForearm}
              {sideNearArmLoad}
            </>
          )}

          {/* Perna próxima */}
          <Limb
            a={pose.hip}
            b={pose.nearKnee}
            width={12.5}
            fill="#3B4054"
            stroke="#78809A"
            highlight={activeSet.has('quads') || activeSet.has('hamstrings') || activeSet.has('adductors')}
            highlightOpacity={highlightOpacity}
          />
          <Limb
            a={pose.nearKnee}
            b={pose.nearFoot}
            width={9.5}
            fill="#3B4054"
            stroke="#78809A"
            highlight={activeSet.has('calves')}
            highlightOpacity={highlightOpacity}
          />
          {(isDualCalf || isSingleCalf) ? <CalfFoot ankle={pose.nearFoot} toeX={viewSpec.start.nearFoot.x + 14} /> : <ProfileFoot ankle={pose.nearFoot} knee={pose.nearKnee} facing={faceDir} apparatus={viewSpec.apparatus} ankleAngleDeg={ankleDeg} />}

          {/* Tronco anatômico lateral */}
          <SideTorso
            shoulder={pose.shoulder}
            hip={pose.hip}
            faceDir={faceDir}
            activeSet={activeSet}
            highlightOpacity={highlightOpacity}
            archOffset={archOffset}
          />

          {/* Pescoço e Cabeça */}
          <Limb a={pose.shoulder} b={pose.neck} width={7.2} fill="#373C4F" stroke="#78809A" />
          <Head head={pose.head} neck={pose.neck} facing={faceDir} />

          {/* Braço próximo */}
          <Limb
            a={pose.shoulder}
            b={pose.nearElbow}
            width={9.5}
            fill="#434960"
            stroke="#8B93B0"
            highlight={activeSet.has('biceps') || activeSet.has('triceps')}
            highlightOpacity={highlightOpacity}
          />
          {activeSet.has('shoulders') && (
            <circle
              cx={pose.shoulder.x}
              cy={pose.shoulder.y}
              r="7"
              fill={ACTIVE_FILL}
              fillOpacity={highlightOpacity}
            />
          )}
          {(activeSet.has('biceps') || activeSet.has('triceps')) && (
            <line
              x1={upperArm[0].x}
              y1={upperArm[0].y}
              x2={upperArm[1].x}
              y2={upperArm[1].y}
              stroke={ACTIVE_FILL}
              strokeOpacity={highlightOpacity}
              strokeWidth="6.2"
              strokeLinecap="round"
            />
          )}
          {!betweenLegs && (
            <>
              {sideForearm}
              {sideNearArmLoad}
            </>
          )}

          {(viewSpec.load === 'bar-wide' || viewSpec.apparatus === 'shoulder-press-machine' || spec.exerciseId === 'ex-remada-maquina-aberta') && (
            <circle cx={pose.nearHand.x + 1} cy={pose.nearHand.y} r="3" fill="#758398" stroke="#E1E8F0" strokeWidth="1.2" />
          )}

          {/* Setas de movimento */}
          {viewSpec.motionArrows.map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill="none"
              stroke="#84CC16"
              strokeWidth="2.1"
              strokeDasharray="4 3"
              strokeLinecap="round"
              markerEnd={`url(#${arrowId})`}
            />
          ))}
        </svg>

        {viewSpec.gripNote && (
          <div className="px-2.5 py-1.5 bg-[#14141A] border-t border-[#22222C] flex items-center gap-2 text-[0.7rem] text-[#C4C9D4]">
            <svg viewBox="-8 -8 16 16" width="28" height="28" aria-hidden="true" className="shrink-0">
              <HandGrip elbow={{ x: 0, y: 8 }} hand={{ x: 0, y: 0 }} role="left" grip={viewSpec.grip} />
            </svg>
            <span className="px-1.5 py-0.5 rounded bg-[#1E2230] border border-[#2E3448] text-[0.62rem] font-semibold uppercase tracking-wide text-[#E2E8F0] shrink-0">
              {GRIP_LABELS[viewSpec.grip]}
            </span>
            <span className="leading-snug">{viewSpec.gripNote}</span>
          </div>
        )}
      </div>
    );
  }

  const standingPlan = activeView === 'top' && spec.topReplacesSide;
  const viewSpec = spec.front;
  const overhead = activeView === 'top';
  const angleLabel = overhead ? 'superior' : 'frontal';
  const pose = standingPlan ? pallofPlan(profile, front, spec.overheadSymmetric ?? true) : front;
  const annotations = standingPlan ? spec.side : viewSpec;
  const leftActive = spec.activeSide !== 'right';
  const rightActive = spec.activeSide !== 'left';
  const leftForearmSeg = subSegment(pose.leftElbow, pose.leftHand, 0.12, 0.72);
  const rightForearmSeg = subSegment(pose.rightElbow, pose.rightHand, 0.12, 0.72);
  const proneOverhead = overhead && viewSpec.endOn === 'prone';
  const shoulderMid = midPoint(pose.leftShoulder, pose.rightShoulder);
  const hipMid = midPoint(pose.leftHip, pose.rightHip);
  const isLegPressFront = viewSpec.apparatus === 'leg-press-45';
  const showForegroundRopeCable =
    viewSpec.apparatus === 'cable-single' && viewSpec.load === 'rope';
  const cfg = viewSpec.apparatusConfig ?? {};
  const sideFaceDir = profile.faceDir ?? 1;
  const leftForearmBehind = !overhead && (profile.farHand.x - profile.farElbow.x) * sideFaceDir < -3;
  const rightForearmBehind = !overhead && (profile.nearHand.x - profile.nearElbow.x) * sideFaceDir < -3;
  const rearOverheadRope =
    showForegroundRopeCable &&
    (spec.side.apparatusConfig?.anchorX ?? 234) < profile.shoulder.x &&
    (cfg.anchorY ?? 24) < pose.head.y;

  const frontUpperArms = (
    <g data-part="upper-arms">
      <Limb
        a={pose.leftShoulder}
        b={pose.leftElbow}
        width={9}
        fill="#434960"
        stroke="#8B93B0"
        highlight={leftActive && (activeSet.has('biceps') || activeSet.has('triceps'))}
        highlightOpacity={highlightOpacity}
      />
      <Limb
        a={pose.rightShoulder}
        b={pose.rightElbow}
        width={9}
        fill="#434960"
        stroke="#8B93B0"
        highlight={rightActive && (activeSet.has('biceps') || activeSet.has('triceps'))}
        highlightOpacity={highlightOpacity}
      />
      {activeSet.has('shoulders') && (
        <>
          {leftActive && <circle cx={pose.leftShoulder.x} cy={pose.leftShoulder.y} r="6.5" fill={ACTIVE_FILL} fillOpacity={highlightOpacity} />}
          {rightActive && <circle cx={pose.rightShoulder.x} cy={pose.rightShoulder.y} r="6.5" fill={ACTIVE_FILL} fillOpacity={highlightOpacity} />}
        </>
      )}
    </g>
  );

  const leftForearm = (
    <g data-part="left-forearm">
      <Limb
        a={pose.leftElbow}
        b={pose.leftHand}
        width={7.5}
        fill="#434960"
        stroke="#8B93B0"
        highlight={leftActive && activeSet.has('forearms')}
        highlightOpacity={highlightOpacity}
      />
      {leftActive && activeSet.has('forearms') && (
        <line
          x1={leftForearmSeg[0].x}
          y1={leftForearmSeg[0].y}
          x2={leftForearmSeg[1].x}
          y2={leftForearmSeg[1].y}
          stroke={ACTIVE_FILL}
          strokeOpacity={highlightOpacity}
          strokeWidth="4.4"
          strokeLinecap="round"
        />
      )}
    </g>
  );

  const rightForearm = (
    <g data-part="right-forearm">
      <Limb
        a={pose.rightElbow}
        b={pose.rightHand}
        width={7.5}
        fill="#434960"
        stroke="#8B93B0"
        highlight={rightActive && activeSet.has('forearms')}
        highlightOpacity={highlightOpacity}
      />
      {rightActive && activeSet.has('forearms') && (
        <line
          x1={rightForearmSeg[0].x}
          y1={rightForearmSeg[0].y}
          x2={rightForearmSeg[1].x}
          y2={rightForearmSeg[1].y}
          stroke={ACTIVE_FILL}
          strokeOpacity={highlightOpacity}
          strokeWidth="4.4"
          strokeLinecap="round"
        />
      )}
    </g>
  );
  // Place the illustration in the plane of the torso, including the side plank.
  const torsoTransform = `matrix(${(pose.rightShoulder.x - pose.leftShoulder.x) / 40}
    ${(pose.rightShoulder.y - pose.leftShoulder.y) / 40}
    ${(hipMid.x - shoulderMid.x) / 50} ${(hipMid.y - shoulderMid.y) / 50}
    ${shoulderMid.x} ${shoulderMid.y})`;

  const rest = viewSpec.start;
  const seated = !overhead && rest.head.y > 45 && rest.leftFoot.y >= 184 &&
    rest.leftKnee.y > rest.leftHip.y && rest.leftKnee.y - rest.leftHip.y < 28;
  const lowerLegs = (
    <g data-part="shins">
      <Limb
        a={pose.leftKnee}
        b={pose.leftFoot}
        width={seated ? 10.5 : 9}
        fill="#3B4054"
        stroke="#78809A"
        highlight={leftActive && activeSet.has('calves')}
        highlightOpacity={highlightOpacity}
      />
      <Limb
        a={pose.rightKnee}
        b={pose.rightFoot}
        width={seated ? 10.5 : 9}
        fill="#3B4054"
        stroke="#78809A"
        highlight={rightActive && activeSet.has('calves')}
        highlightOpacity={highlightOpacity}
      />
    </g>
  );
  const thighs = (
    <g data-part="thighs">
      <Limb
        a={pose.leftHip}
        b={pose.leftKnee}
        width={seated ? 14 : 11.5}
        fill="#3B4054"
        stroke="#78809A"
        highlight={leftActive && activeSet.has('quads')}
        highlightOpacity={highlightOpacity}
      />
      <Limb
        a={pose.rightHip}
        b={pose.rightKnee}
        width={seated ? 14 : 11.5}
        fill="#3B4054"
        stroke="#78809A"
        highlight={rightActive && activeSet.has('quads')}
        highlightOpacity={highlightOpacity}
      />
      {activeSet.has('adductors') && (
        <>
          <line
            x1={pose.leftHip.x + 4}
            y1={pose.leftHip.y + 4}
            x2={pose.leftKnee.x + 3}
            y2={pose.leftKnee.y - 4}
            stroke={ACTIVE_FILL}
            strokeOpacity={highlightOpacity}
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <line
            x1={pose.rightHip.x - 4}
            y1={pose.rightHip.y + 4}
            x2={pose.rightKnee.x - 3}
            y2={pose.rightKnee.y - 4}
            stroke={ACTIVE_FILL}
            strokeOpacity={highlightOpacity}
            strokeWidth="6.5"
            strokeLinecap="round"
          />
        </>
      )}
    </g>
  );
  const splitSquat = viewSpec.apparatus === 'bulgarian-bench';
  const legMachine = ['seated-leg-curl', 'leg-extension'].includes(viewSpec.apparatus);
  const frontFeet = (['left', 'right'] as const).map((side) => {
    const ankle = pose[`${side}Foot`];
    if (isDualCalf || (isSingleCalf && side === 'right')) {
      return <CalfFoot key={side} ankle={ankle} toeX={ankle.x + (side === 'left' ? -3 : 3)} front />;
    }
    const sole = legMachine && ankle.y - pose[`${side}Knee`].y < 22;
    return <FrontFoot key={side} ankle={ankle} sole={sole} dorsiflex={dorsiflexNorm} />;
  });
  const frontLegs = (
    <g>
      {splitSquat ? <>{lowerLegs}{frontFeet}{thighs}</> : <>{thighs}{lowerLegs}{!isLegPressFront && !legMachine && frontFeet}</>}

    </g>
  );

  const legPressFootMid = midPoint(pose.leftFoot, pose.rightFoot);
  const legPressSledY = Math.min(168, Math.max(46, legPressFootMid.y - 5));

  return (
    <div className="relative rounded-2xl bg-[#101014] border border-[#24242E] overflow-hidden">
      {label && (
        <div className="px-2.5 py-1.5 bg-[#14141A] border-b border-[#22222C] text-[0.7rem] font-semibold text-[#D1D5DB]">
          {label}
        </div>
      )}
      <svg
        viewBox={standingPlan ? '8 23 254 174' : '0 0 320 220'}
        className={`w-full ${compact ? 'h-40' : 'h-52 sm:h-56'} block select-none`}
        role="img"
        aria-label={label ? `${label} (vista ${angleLabel})` : `Vista ${angleLabel} da execução`}
      >
        <defs>
          <marker
            id={arrowId}
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="5.5"
            markerHeight="5.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 9 5 L 0 9 z" fill="#84CC16" />
          </marker>
        </defs>

        {standingPlan ? <PallofOverhead pose={pose} cfg={spec.side.apparatusConfig ?? {}} apparatus={spec.side.apparatus} /> : <>
        {overhead ? (
          <rect x={viewSpec.apparatus === 'mat' ? 110 : 145} y="16"
            width={viewSpec.apparatus === 'mat' ? 100 : 30} height={viewSpec.apparatus === 'mat' ? 200 : 138}
            rx="7" fill="#242B38" stroke="#596377" />
        ) : (
          <>
            <line x1="20" y1="190" x2="300" y2="190" stroke="#262834" strokeWidth="2" />
            {renderFrontApparatus(viewSpec.apparatus, pose, viewSpec, spec.exerciseId)}
          </>
        )}

        {/* Pernas (atrás do tronco por padrão; na frente do tronco no Leg Press 45°) */}
        {!isLegPressFront && frontLegs}

        {viewSpec.load === 'dumbbell-shared' && <>
          <SharedDumbbell hand={midPoint(pose.leftHand, pose.rightHand)} profile={profile} view="front" />
          {drawHand('left', pose.leftElbow, pose.leftHand)}
          {drawHand('right', pose.rightElbow, pose.rightHand)}
        </>}
        {/* Tronco frontal anatômico (pelve alinhada em y≈52 para preservar proporção das pernas) */}
        {viewSpec.endOn && !overhead ? (
          <ellipse cx={shoulderMid.x} cy={(shoulderMid.y + hipMid.y) / 2} rx="21"
            ry={9 + Math.abs(hipMid.y - shoulderMid.y) / 2} fill="#4C586E" stroke="#8D99AA" strokeWidth="1.2" />
        ) : <g transform={torsoTransform}>
          <path
            d="M-20 0 Q-12 -1.5 -5.5 -4.5 Q0 -2 5.5 -4.5 Q12 -1.5 20 0
               Q21.5 9 15.5 23 Q12 31.5 13 40 L14.5 47.5
               Q7 52.2 0 52.2 Q-7 52.2 -14.5 47.5
               L-13 40 Q-12 31.5 -15.5 23 Q-21.5 9 -20 0Z"
            fill="#495369"
            stroke="#8996AA"
            strokeWidth="1.1"
          />
          {proneOverhead ? (
            <>
              <path d="M0 1 L0 39" stroke="#353F54" strokeWidth="1.4" />
              {[-1, 1].map((side) => (
                <path
                  key={side}
                  transform={`scale(${side} 1)`}
                  d="M3 5 Q11 4 15.5 11 L12.5 22 Q7 20 3 13Z"
                  fill="#3A4459"
                  opacity="0.75"
                />
              ))}
            </>
          ) : (
            <>
              {(activeSet.has('traps') || activeSet.has('upper-back')) && (
                <path
                  d="M-14 -0.5 Q-6 -4.5 0 -2 Q6 -4.5 14 -0.5 L11 4.5 Q0 2.5 -11 4.5Z"
                  fill={ACTIVE_FILL}
                  opacity={highlightOpacity}
                />
              )}
              {[-1, 1].map((side) => (
                <g key={side} transform={`scale(${side} 1)`}>
                  <path
                    d="M1.2 4 Q10.5 0.5 16.8 4.5 L15.5 13.5 Q9.5 18.5 1.8 14.5Z"
                    fill={activeSet.has('chest') ? ACTIVE_FILL : '#627085'}
                    opacity={activeSet.has('chest') ? highlightOpacity : 0.8}
                  />
                  <path
                    d="M16.5 13 Q16.5 23 11.2 33.5 L9 28 11 17Z"
                    fill={activeSet.has('lats') || activeSet.has('upper-back') ? ACTIVE_FILL : '#374257'}
                    opacity={activeSet.has('lats') || activeSet.has('upper-back') ? highlightOpacity : 0.8}
                  />
                  <path
                    d="M1.2 18.5 Q6 17.5 8.8 20.5 Q7.2 31.5 5.2 37.5 L1.2 39.5Z"
                    fill={activeSet.has('abs') ? ACTIVE_FILL : '#536074'}
                    opacity={activeSet.has('abs') ? highlightOpacity : 1}
                  />
                  {activeSet.has('obliques') && (
                    <path
                      d="M11.8 21.5 L9.2 37.5 6.2 39.5 Q6.8 30 11.8 21.5Z"
                      fill={ACTIVE_ACCENT}
                      opacity={highlightOpacity}
                    />
                  )}
                </g>
              ))}
              {activeSet.has('lower-back') && (
                <path
                  d="M-8 31 Q0 29 8 31 L7 38.5 Q0 40.5 -7 38.5Z"
                  fill={ACTIVE_FILL}
                  opacity={highlightOpacity * 0.78}
                />
              )}
            </>
          )}
          <path
            d="M-13.2 40 Q0 44 13.2 40 L14.5 47.5 Q7 52.2 0 52.2 Q-7 52.2 -14.5 47.5Z"
            fill="#333D51"
          />
        </g>}
        {activeSet.has('glutes') && (
          <>
            {leftActive && <circle cx={pose.leftHip.x - 2} cy={pose.leftHip.y} r="7" fill={ACTIVE_FILL} fillOpacity={highlightOpacity} />}
            {rightActive && <circle cx={pose.rightHip.x + 2} cy={pose.rightHip.y} r="7" fill={ACTIVE_FILL} fillOpacity={highlightOpacity} />}
          </>
        )}

        {viewSpec.apparatus === 'seated-leg-curl' && (
          <rect data-part="thigh-pad" x="128" y={pose.leftKnee.y - 9} width="64" height="7" rx="3" fill="#526078" stroke="#8491A5" />
        )}
        {viewSpec.apparatus === 'leg-extension' && (
          <rect x={pose.leftFoot.x - 14} y={pose.leftFoot.y - 10} width={pose.rightFoot.x - pose.leftFoot.x + 28}
            height="8" rx="4" fill="#526078" stroke="#8390A3" />
        )}
        {legMachine && frontFeet}
        {/* Corda traseira e antebraços dobrados atrás da cabeça/braços em 3D */}
        {rearOverheadRope && (
          <CableRope
            anchor={{ x: cfg.anchorX ?? 160, y: cfg.anchorY ?? 20 }}
            ring={ropeRing(spec, profile, front).front}
            hands={[pose.leftHand, pose.rightHand]}
          />
        )}
        {leftForearmBehind && leftForearm}
        {rightForearmBehind && rightForearm}
        {rearOverheadRope && leftForearmBehind && drawHand('left', pose.leftElbow, pose.leftHand)}
        {rearOverheadRope && rightForearmBehind && drawHand('right', pose.rightElbow, pose.rightHand)}

        {/* Pescoço e Cabeça */}
        <Limb a={shoulderMid} b={pose.neck} width={7.4} fill="#373C4F" stroke="#78809A" />
        <Head head={pose.head} neck={pose.neck} endOn={viewSpec.endOn} />

        {(viewSpec.apparatus === 'chest-supported-row' || spec.exerciseId === 'ex-voador-invertido') && (
          <rect x={shoulderMid.x - 12} y={shoulderMid.y + 6} width="24" height="36" rx="5" fill="#293343" stroke="#657186" />
        )}
        {/* Braços */}
        {frontUpperArms}
        {!leftForearmBehind && leftForearm}
        {!rightForearmBehind && rightForearm}

        {/* Primeiro plano do Leg Press 45°: pernas à frente do tronco + plataforma móvel sob os pés */}
        {isLegPressFront && (
          <g>
            {frontLegs}
            <line x1="88" y1={legPressSledY} x2="102" y2={legPressSledY} stroke="#64748B" strokeWidth="4" />
            <line x1="218" y1={legPressSledY} x2="232" y2={legPressSledY} stroke="#64748B" strokeWidth="4" />
            <rect
              x="102"
              y={legPressSledY - 5.5}
              width="116"
              height="11"
              rx="4"
              fill="#3F4B60"
              stroke="#94A3B8"
              strokeWidth="1.4"
            />
            <FrontFoot ankle={pose.leftFoot} sole />
            <FrontFoot ankle={pose.rightFoot} sole />
          </g>
        )}

        {/* Cabo da polia em primeiro plano para corda frontal (ex.: tríceps polia / face pull) */}
        {spec.exerciseId === 'ex-pallof-press' && (
          <line x1={cfg.anchorX} y1={cfg.anchorY} x2={midPoint(pose.leftHand, pose.rightHand).x}
            y2={pose.leftHand.y} stroke="#A6B3C8" strokeWidth="1.8" />
        )}
        {showForegroundRopeCable && !rearOverheadRope && (
          <CableRope
            anchor={{ x: cfg.anchorX ?? 160, y: cfg.anchorY ?? 24 }}
            ring={ropeRing(spec, profile, front).front}
            hands={[pose.leftHand, pose.rightHand]}
          />
        )}

        {/* Carga + Mãos/Pegada */}
        {spec.exerciseId === 'ex-remada-maquina-aberta' && [pose.leftHand, pose.rightHand].map((hand, i) => (
          <line key={i} x1={hand.x - 9} x2={hand.x + 9} y1={hand.y} y2={hand.y} stroke="#BDC9D9" strokeWidth="4" strokeLinecap="round" />
        ))}
        {renderFrontLoad(viewSpec.load, pose, viewSpec, spec.exerciseId)}
        {viewSpec.load === 'dumbbell-shared-front' && (
          <ProjectedDumbbell
            hand={midPoint(pose.leftHand, pose.rightHand)}
            axis={{ x: 0, y: 1, towardCamera: 0 }}
          />
        )}

        {viewSpec.load !== 'dumbbell-shared' && (
          <>
            {!(rearOverheadRope && leftForearmBehind) && drawHand('left', pose.leftElbow, pose.leftHand)}
            {!(rearOverheadRope && rightForearmBehind) && drawHand('right', pose.rightElbow, pose.rightHand)}
          </>
        )}
        </>}

        {/* Setas de movimento */}
        {annotations.motionArrows.map((d, idx) => (
          <path
            key={idx}
            d={d}
            fill="none"
            stroke="#84CC16"
            strokeWidth="2.1"
            strokeDasharray="4 3"
            strokeLinecap="round"
            markerEnd={`url(#${arrowId})`}
          />
        ))}
      </svg>

      {annotations.gripNote && (
        <div className="px-2.5 py-1.5 bg-[#14141A] border-t border-[#22222C] flex items-center gap-2 text-[0.7rem] text-[#C4C9D4]">
          <svg viewBox="-8 -8 16 16" width="28" height="28" aria-hidden="true" className="shrink-0">
              <HandGrip elbow={{ x: 0, y: 8 }} hand={{ x: 0, y: 0 }} role="left" grip={viewSpec.grip} />
            </svg>
            <span className="px-1.5 py-0.5 rounded bg-[#1E2230] border border-[#2E3448] text-[0.62rem] font-semibold uppercase tracking-wide text-[#E2E8F0] shrink-0">
            {GRIP_LABELS[viewSpec.grip]}
          </span>
          <span className="leading-snug">{annotations.gripNote}</span>
        </div>
      )}
    </div>
  );
}

interface ExerciseExecutionPlayerProps {
  spec: ExerciseAnimationSpec;
  phaseLabels: { start: string; end: string };
}

export function ExerciseExecutionPlayer({
  spec,
  phaseLabels,
}: ExerciseExecutionPlayerProps) {
  const [viewMode, setViewMode] = useState<'animated' | 'phases'>('animated');
  const [activeView, setActiveView] = useState<AnimationView>(spec.defaultView);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<0.5 | 1>(1);
  const [progress, setProgress] = useState(0);

  const cyclePhase = useRef(0);

  useEffect(() => {
    setActiveView(spec.defaultView);
  }, [spec.exerciseId, spec.defaultView]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setPlaying(false);
    }
  }, []);

  useEffect(() => {
    if (viewMode !== 'animated' || !playing) return;
    let rafId = 0;
    let lastTime = performance.now();
    let phase = cyclePhase.current;
    const cycleMs = 3200;

    const tick = (now: number) => {
      const dt = Math.min(100, now - lastTime);
      lastTime = now;
      phase = (phase + (dt * speed) / cycleMs) % 1;
      cyclePhase.current = phase;
      // Vai (0->1) com breve pausa no pico e volta (1->0)
      let p: number;
      if (phase < 0.36) {
        p = phase / 0.36;
      } else if (phase < 0.46) {
        p = 1;
      } else if (phase < 0.92) {
        p = 1 - (phase - 0.46) / 0.46;
      } else {
        p = 0;
      }
      setProgress(p);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [viewMode, playing, speed]);

  return (
    <div className="space-y-2.5">
      {/* Controles de Modo (Animação vs Fases) + Vista Ortogonal (Lateral vs Frontal) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-0.5 rounded-xl bg-[#101014] border border-[#25252C]">
          <button
            type="button"
            onClick={() => setViewMode('animated')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
              viewMode === 'animated'
                ? 'bg-[#25252C] text-[#F4F4F6]'
                : 'text-[#9CA3AF] hover:text-[#F4F4F6]'
            }`}
          >
            Animação
          </button>
          <button
            type="button"
            onClick={() => setViewMode('phases')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
              viewMode === 'phases'
                ? 'bg-[#25252C] text-[#F4F4F6]'
                : 'text-[#9CA3AF] hover:text-[#F4F4F6]'
            }`}
          >
            Fases (2 imagens)
          </button>
        </div>

        {/* Alternador de vista ortogonal */}
        <div
          role="group"
          aria-label="Ângulo de visualização"
          className="inline-flex items-center p-0.5 rounded-xl bg-[#101014] border border-[#25252C]"
        >
          <span className="pl-2 pr-1 text-[#6B7280]" aria-hidden="true">
            <Eye className="w-3.5 h-3.5" />
          </span>
          {exerciseViews(spec).map((view) => (
            <button key={view} type="button" aria-pressed={activeView === view}
              onClick={() => setActiveView(view)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                activeView === view ? 'bg-[#25252C] text-[#F4F4F6]' : 'text-[#9CA3AF] hover:text-[#F4F4F6]'
              }`}>
              {{ side: 'Vista Lateral', front: 'Vista Frontal', top: 'Vista Superior' }[view]}
            </button>
          ))}
        </div>
      </div>

      {viewMode === 'animated' && (
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setPlaying((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1E1E24] border border-[#2C2C35] text-xs font-semibold text-[#F4F4F6] hover:border-[#84CC16]/60"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {playing ? 'Pausar' : 'Reproduzir'}
          </button>
          <button
            type="button"
            onClick={() => setSpeed((s) => (s === 1 ? 0.5 : 1))}
            title="Alternar velocidade"
            className="px-2 py-1 rounded-lg bg-[#1E1E24] border border-[#2C2C35] text-xs font-semibold text-[#9CA3AF] hover:text-white tabular-nums"
          >
            {speed === 1 ? '1×' : '0.5×'}
          </button>
        </div>
      )}

      {viewMode === 'animated' ? (
        <div className="space-y-1.5">
          <ExerciseExecutionScene
            spec={spec}
            view={activeView}
            progress={progress}
            label={progress < 0.5 ? phaseLabels.start : phaseLabels.end}
          />
          <div className="flex items-center gap-2 px-1">
            <span className="text-[0.7rem] text-[#9CA3AF] shrink-0">Início</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(progress * 100)}
              onChange={(e) => {
                setPlaying(false);
                const position = Number(e.target.value) / 100;
                cyclePhase.current = position * 0.36;
                setProgress(position);
              }}
              aria-label="Posição da execução"
              className="w-full accent-[#D95353] h-1.5 bg-[#25252C] rounded-lg cursor-pointer"
            />
            <span className="text-[0.7rem] text-[#9CA3AF] shrink-0">Contração</span>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <ExerciseExecutionScene
            spec={spec}
            view={activeView}
            progress={0}
            label={`1. ${phaseLabels.start}`}
            compact
          />
          <ExerciseExecutionScene
            spec={spec}
            view={activeView}
            progress={1}
            label={`2. ${phaseLabels.end}`}
            compact
          />
        </div>
      )}
    </div>
  );
}
