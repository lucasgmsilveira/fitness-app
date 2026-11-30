import { Check, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { formatDuration } from '../../utils/date';

interface SetCountdownBarProps {
  exerciseName: string;
  setNumber: number;
  remainingSec: number;
  totalSec: number;
  running: boolean;
  onToggleRun: () => void;
  onAdjust: (deltaSec: number) => void;
  onReset: () => void;
  onCompleteNow: () => void;
  onDismiss: () => void;
}

export function SetCountdownBar({
  exerciseName,
  setNumber,
  remainingSec,
  totalSec,
  running,
  onToggleRun,
  onAdjust,
  onReset,
  onCompleteNow,
  onDismiss,
}: SetCountdownBarProps) {
  const pct = totalSec > 0 ? Math.min(100, Math.max(0, (remainingSec / totalSec) * 100)) : 0;

  return (
    <div className="rounded-2xl bg-[#16161A] border border-[#38BDF8]/40 p-3 space-y-2.5 shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Timer className="w-4 h-4 text-[#38BDF8] shrink-0" />
          <span className="text-xs font-medium text-[#38BDF8] truncate">
            Tempo da Série #{setNumber} · {exerciseName}
          </span>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fechar cronômetro da série"
          className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-2xl font-bold tabular-nums text-[#F4F4F6]">
          {formatDuration(remainingSec)}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAdjust(-10)}
            className="px-2 py-1 rounded-lg bg-[#1E1E24] text-xs text-[#D1D5DB] hover:bg-[#2A2A33]"
          >
            -10s
          </button>
          <button
            type="button"
            onClick={() => onAdjust(10)}
            className="px-2 py-1 rounded-lg bg-[#1E1E24] text-xs text-[#D1D5DB] hover:bg-[#2A2A33]"
          >
            +10s
          </button>
          <button
            type="button"
            onClick={onToggleRun}
            aria-label={running ? 'Pausar cronômetro da série' : 'Retomar cronômetro da série'}
            className="p-1.5 rounded-lg bg-[#38BDF8] text-black hover:bg-sky-300"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onReset}
            aria-label="Reiniciar cronômetro da série"
            className="p-1.5 rounded-lg bg-[#1E1E24] text-[#9CA3AF] hover:text-white"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="h-1.5 w-full rounded-full bg-[#25252C] overflow-hidden">
        <div
          className="h-full bg-[#38BDF8] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <button
        type="button"
        onClick={onCompleteNow}
        className="w-full py-2 rounded-xl bg-[#84CC16] hover:bg-lime-400 text-black text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
      >
        <Check className="w-4 h-4 stroke-[2.5]" />
        Concluir Série
      </button>
    </div>
  );
}
