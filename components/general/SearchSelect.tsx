'use client';

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { focusAdjacent } from '@/lib/utils/formKeyboard';

export interface SearchOption<T = unknown> {
  value: string;
  label: string;
  /** Текст, по которому ищем (по умолчанию label) */
  search?: string;
  /** Как показать пункт в списке (по умолчанию label) */
  content?: ReactNode;
  data?: T;
}

interface SearchSelectProps<T> {
  id?: string;
  /** Выбранное значение; массив — множественный выбор */
  value: string | string[];
  /** При множественном выборе вызывается с пунктом, который переключили */
  onChange: (value: string, option: SearchOption<T> | null) => void;
  /** Готовый список с поиском на клиенте */
  options?: SearchOption<T>[];
  /** Асинхронный поиск вместо options */
  loadOptions?: (query: string) => Promise<SearchOption<T>[]>;
  /** Повторить loadOptions при изменении (например, когда догрузились данные) */
  reloadKey?: unknown;
  minChars?: number;
  /** Подпись выбранного значения, если его может не быть в options */
  selectedLabel?: string | null;
  placeholder: string;
  searchPlaceholder?: string;
  emptyText?: string;
  /** Если задано, выбор можно сбросить: пунктом списка, крестиком или Delete */
  clearLabel?: string;
  className?: string;
  autoFocus?: boolean;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}

const CLEAR_VALUE = '__clear__';

/**
 * Выпадающий список с поиском, полностью управляемый с клавиатуры:
 * ↓ или первая буква — открыть, ↑/↓ — выбрать, Enter — подтвердить,
 * Tab — подтвердить и перейти к следующему полю, Esc — закрыть.
 */
export default function SearchSelect<T = unknown>({
  id,
  value,
  onChange,
  options,
  loadOptions,
  reloadKey,
  minChars = 1,
  selectedLabel,
  placeholder,
  searchPlaceholder = 'Поиск...',
  emptyText = 'Ничего не найдено',
  clearLabel,
  className,
  autoFocus,
  triggerRef,
}: SearchSelectProps<T>) {
  const multiple = Array.isArray(value);
  const isAsync = !!loadOptions;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState('');
  const [loaded, setLoaded] = useState<{ query: string; options: SearchOption<T>[] } | null>(null);

  const ownTriggerRef = useRef<HTMLButtonElement>(null);
  const buttonRef = triggerRef ?? ownTriggerRef;
  const inputRef = useRef<HTMLInputElement>(null);
  // Искал или листал ли пользователь: иначе Tab не должен ничего выбирать
  const interactedRef = useRef(false);
  const loadRef = useRef(loadOptions);
  useEffect(() => {
    loadRef.current = loadOptions;
  });

  const trimmed = query.trim();
  const tooShort = isAsync && trimmed.length < minChars;
  // Пока ответ не соответствует запросу, старые пункты не показываем,
  // чтобы Enter не выбрал устаревший результат
  const loading = isAsync && !tooShort && loaded?.query !== trimmed;

  useEffect(() => {
    if (!open || !isAsync || tooShort) return;
    let cancelled = false;
    const handle = setTimeout(async () => {
      let result: SearchOption<T>[] = [];
      try {
        result = (await loadRef.current?.(trimmed)) ?? [];
      } catch (error) {
        console.error('Error searching options:', error);
      }
      if (!cancelled) setLoaded({ query: trimmed, options: result });
    }, trimmed ? 200 : 0);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [open, isAsync, tooShort, trimmed, reloadKey]);

  const words = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
  const visible: SearchOption<T>[] = isAsync
    ? tooShort || loading
      ? []
      : (loaded?.options ?? [])
    : (options ?? []).filter((o) => {
        const text = (o.search ?? o.label).toLowerCase();
        return words.every((w) => text.includes(w));
      });

  const isSelected = (v: string) => (multiple ? value.includes(v) : value === v);
  const hasValue = value.length > 0;
  const showClear = !!clearLabel && !multiple && hasValue;

  const label = multiple
    ? hasValue
      ? `Выбрано: ${value.length}`
      : null
    : hasValue
      ? (selectedLabel ?? options?.find((o) => o.value === value)?.label)
      : null;

  const openWith = (initialQuery: string) => {
    interactedRef.current = initialQuery !== '';
    setQuery(initialQuery);
    setLoaded(null);
    setHighlighted(multiple ? '' : value);
    setOpen(true);
  };

  /** Закрывает список и сразу ставит фокус: на само поле или на соседнее. */
  const close = (direction: 0 | 1 | -1 = 0) => {
    flushSync(() => setOpen(false));
    const button = buttonRef.current;
    if (!button) return;
    if (direction === 0) button.focus();
    else focusAdjacent(button, direction);
  };

  const pick = (picked: string) => {
    if (picked === CLEAR_VALUE) {
      onChange('', null);
      return;
    }
    const option = visible.find((o) => o.value === picked);
    if (option) onChange(option.value, option);
  };

  const handleTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) openWith('');
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && showClear) {
      e.preventDefault();
      onChange('', null);
    } else if (e.key.length === 1 && e.key !== ' ') {
      // Начали печатать на закрытом списке — сразу ищем
      e.preventDefault();
      if (open) setQuery((prev) => prev + e.key);
      else openWith(e.key);
    }
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      interactedRef.current = true;
    } else if (e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      if (!multiple && interactedRef.current) pick(highlighted);
      close(e.shiftKey ? -1 : 1);
    }
  };

  return (
    <Popover
      modal
      open={open}
      onOpenChange={(next) => (next ? openWith('') : close())}
    >
      <PopoverTrigger asChild>
        <Button
          ref={buttonRef}
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          autoFocus={autoFocus}
          onKeyDown={handleTriggerKeyDown}
          className={cn('w-full min-w-0 justify-between font-normal', className)}
        >
          <span
            className={cn(
              'min-w-0 flex-1 truncate text-left',
              !label && 'text-muted-foreground'
            )}
          >
            {label || placeholder}
          </span>
          {showClear && (
            // Только для мыши: с клавиатуры выбор сбрасывает Delete
            <span
              aria-hidden
              title="Очистить"
              className="pointer-events-auto shrink-0 rounded-sm p-0.5 hover:bg-muted"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onChange('', null);
              }}
            >
              <X className="h-4 w-4" />
            </span>
          )}
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        // hidden: без анимации закрытия, чтобы следующий ввод не терялся
        className="w-(--radix-popover-trigger-width) min-w-[260px] p-0 data-[state=closed]:hidden"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          const input = inputRef.current;
          input?.focus();
          input?.setSelectionRange(input.value.length, input.value.length);
        }}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <Command shouldFilter={false} value={highlighted} onValueChange={setHighlighted}>
          <CommandInput
            ref={inputRef}
            placeholder={searchPlaceholder}
            value={query}
            onValueChange={(next) => {
              interactedRef.current = true;
              setQuery(next);
            }}
            onKeyDown={handleInputKeyDown}
          />
          <CommandList>
            {visible.length === 0 && (
              <div className="py-6 text-center text-sm text-muted-foreground">
                {loading ? 'Поиск…' : tooShort ? 'Начните вводить текст для поиска' : emptyText}
              </div>
            )}
            <CommandGroup>
              {clearLabel && !multiple && !trimmed && (
                <CommandItem
                  value={CLEAR_VALUE}
                  onSelect={() => {
                    pick(CLEAR_VALUE);
                    close();
                  }}
                >
                  {clearLabel}
                </CommandItem>
              )}
              {visible.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.value}
                  onSelect={() => {
                    pick(option.value);
                    if (!multiple) close();
                  }}
                >
                  <Check
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isSelected(option.value) ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  <div className="min-w-0 flex-1">{option.content ?? option.label}</div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
