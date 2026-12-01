import { useEffect, useState, type InputHTMLAttributes } from 'react';

type NumberInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  value: number;
  onValueChange: (value: number) => void;
};

function parseDraft(draft: string): number {
  if (draft.trim() === '') return 0;
  const parsed = Number(draft);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Campo numérico controlado que guarda o texto digitado como rascunho.
 * Permite apagar o campo por completo (sem o "0" reaparecer e virar "080")
 * enquanto o estado do componente pai continua numérico (vazio = 0).
 */
export function NumberInput({ value, onValueChange, onBlur, ...rest }: NumberInputProps) {
  const [draft, setDraft] = useState(() => String(value));

  // Sincroniza mudanças externas (ex.: "Usar soma dos macros", reabrir o modal).
  useEffect(() => {
    if (parseDraft(draft) !== value) setDraft(String(value));
  }, [value, draft]);

  return (
    <input
      {...rest}
      type="number"
      value={draft}
      onChange={(e) => {
        // Remove zeros à esquerda ("080" → "80"), mantendo "0" e "0.5".
        const next = e.target.value.replace(/^0+(?=\d)/, '');
        setDraft(next);
        onValueChange(parseDraft(next));
      }}
      onBlur={(e) => {
        if (draft.trim() === '') setDraft(String(value));
        onBlur?.(e);
      }}
    />
  );
}
