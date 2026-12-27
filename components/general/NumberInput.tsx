'use client';

import { useState, type ComponentProps } from 'react';
import { Input } from '@/components/ui/input';

type NumberInputProps = Omit<ComponentProps<typeof Input>, 'type' | 'value' | 'onChange'> & {
  value: number;
  onValueChange: (value: number) => void;
  /** Значение, которое уходит наружу, пока поле пустое */
  emptyValue?: number;
  integer?: boolean;
};

/**
 * Числовое поле: при фокусе выделяет значение, а при вводе позволяет
 * временно стереть его полностью, не подставляя 0 или 1 под курсор.
 */
export default function NumberInput({
  value,
  onValueChange,
  emptyValue = 0,
  integer = false,
  onFocus,
  onBlur,
  ...props
}: NumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);

  const parse = (raw: string) => (integer ? parseInt(raw) : parseFloat(raw)) || emptyValue;

  // Черновик показываем, только пока он соответствует value: если значение
  // изменили снаружи (сброс формы, ограничение), показываем его
  const shown = draft !== null && parse(draft) === value ? draft : value;

  return (
    <Input
      inputMode={integer ? 'numeric' : 'decimal'}
      {...props}
      type="number"
      value={shown}
      onChange={(e) => {
        setDraft(e.target.value);
        onValueChange(parse(e.target.value));
      }}
      onFocus={(e) => {
        e.target.select();
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setDraft(null);
        onBlur?.(e);
      }}
    />
  );
}
