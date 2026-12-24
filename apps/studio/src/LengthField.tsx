import { formatInches, parseLength, type Length } from '@studio/units';
import { useState } from 'react';

interface LengthFieldProps {
  readonly label: string;
  readonly value: Length;
  readonly min?: Length;
  readonly onChange: (value: Length) => void;
}

/** Accepts anything `parseLength` reads. Applies on Enter or blur; Escape restores the value. */
export function LengthField({ label, value, min, onChange }: LengthFieldProps) {
  const [draft, setDraft] = useState<string>();
  const parsed = draft === undefined ? value : parseLength(draft);
  const isValid = parsed !== undefined && (min === undefined || parsed >= min);

  const commit = () => {
    if (draft === undefined || !isValid) return;
    setDraft(undefined);
    // Untouched text can be rounded for display, so only a real edit may change the value.
    if (draft !== formatInches(value) && parsed !== value) onChange(parsed);
  };

  return (
    <label className="field">
      <span>{label}</span>
      <input
        value={draft ?? formatInches(value)}
        aria-invalid={!isValid}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
          if (event.key === 'Escape') setDraft(undefined);
        }}
      />
    </label>
  );
}
