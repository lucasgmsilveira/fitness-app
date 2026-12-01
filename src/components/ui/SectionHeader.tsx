import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

interface SectionHeaderProps {
  title: string;
  count?: number;
  /** Texto secundário discreto (ex: "opcional"). */
  hint?: string;
  /** Quando definido, o cabeçalho vira um botão que colapsa/expande a seção. */
  collapsed?: boolean;
  onToggle?: () => void;
  /** Ações à direita (ex: botão Adicionar). Ficam fora da área clicável. */
  actions?: ReactNode;
  size?: 'sm' | 'md';
}

/**
 * Cabeçalho padrão das seções de treino (Aquecimento / Treino Principal /
 * Volta à Calma). Mesmo peso visual para todas: nenhuma cor de destaque, a
 * hierarquia vem de tipografia + linha divisória.
 */
export function SectionHeader({
  title,
  count,
  hint,
  collapsed = false,
  onToggle,
  actions,
  size = 'md',
}: SectionHeaderProps) {
  const textSize = size === 'sm' ? 'text-[0.6875rem]' : 'text-xs';
  const content = (
    <>
      {onToggle && (
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-[#9CA3AF] transition-transform ${
            collapsed ? '-rotate-90' : ''
          }`}
        />
      )}
      <span
        className={`${textSize} font-semibold uppercase tracking-wider text-[#E5E7EB] whitespace-nowrap`}
      >
        {title}
      </span>
      {typeof count === 'number' && (
        <span className={`${textSize} tabular-nums text-[#6B7280]`}>({count})</span>
      )}
      {hint && <span className={`${textSize} text-[#6B7280] whitespace-nowrap`}>· {hint}</span>}
      <span className="flex-1 h-px bg-[#2A2A33] ml-1" aria-hidden="true" />
    </>
  );

  return (
    <div className="flex items-center gap-2 pt-1">
      {onToggle ? (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          className="flex-1 min-w-0 flex items-center gap-1.5 text-left py-1 hover:opacity-80"
        >
          {content}
        </button>
      ) : (
        <div className="flex-1 min-w-0 flex items-center gap-1.5 py-1">{content}</div>
      )}
      {actions}
    </div>
  );
}
