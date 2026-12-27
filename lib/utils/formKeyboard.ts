import type { KeyboardEvent } from 'react';

const TABBABLE = 'input, textarea, select, button, a[href], [tabindex]';
const FIELD =
  'input, textarea, select, [role="combobox"], [role="checkbox"], [role="switch"]';
const SUBMIT = '[data-form-submit]';

// Поля, где стрелки вверх/вниз не нужны самому полю (в date они меняют дату)
const ARROW_INPUT_TYPES = ['text', 'number', 'tel', 'email', 'search', 'url'];

function getFocusable(scope: Element, selector: string): HTMLElement[] {
  return Array.from(scope.querySelectorAll<HTMLElement>(selector)).filter(
    (el) =>
      el.tabIndex >= 0 &&
      !el.matches(':disabled') &&
      el.getClientRects().length > 0
  );
}

function focusElement(el: HTMLElement) {
  el.focus();
  if (el instanceof HTMLInputElement) el.select();
}

/** Переводит фокус на соседний элемент внутри диалога — как обычный Tab. */
export function focusAdjacent(from: HTMLElement, direction: 1 | -1) {
  const scope = from.closest('[role="dialog"]') ?? document.body;
  const elements = getFocusable(scope, TABBABLE);
  const next = elements[elements.indexOf(from) + direction];
  focusElement(next ?? from);
}

/**
 * Клавиатура для форм в модалках. Вешается как onKeyDown на контейнер формы,
 * главная кнопка помечается атрибутом data-form-submit.
 *
 * - Enter — следующее поле; после последнего — фокус на главной кнопке
 * - ↑ / ↓ — предыдущее / следующее поле (в списках выбора стрелки открывают список)
 * - Ctrl/⌘ + Enter — нажать главную кнопку из любого места формы
 */
export function handleFormKeyDown(e: KeyboardEvent<HTMLElement>) {
  const form = e.currentTarget;
  const target = e.target as HTMLElement;

  // React-события всплывают и из порталов (выпадающие списки, вложенные диалоги)
  if (e.defaultPrevented || e.nativeEvent.isComposing || !form.contains(target)) return;

  // Последняя: во вложенной подформе может быть своя кнопка
  const submit = Array.from(form.querySelectorAll<HTMLButtonElement>(SUBMIT)).at(-1);

  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    if (e.repeat || !submit) return;
    // Сначала уводим фокус, чтобы сработали onBlur-проверки полей, затем жмём
    submit.focus();
    setTimeout(() => submit.click(), 0);
    return;
  }

  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;

  const isInput = target instanceof HTMLInputElement;

  if (e.key === 'Enter') {
    // Удержание Enter не должно «пролететь» форму и отправить её
    if (e.repeat && !(target instanceof HTMLTextAreaElement)) {
      e.preventDefault();
      return;
    }
    if (!isInput) return;
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const role = target.getAttribute('role');
    const movable =
      (isInput && ARROW_INPUT_TYPES.includes(target.type)) ||
      role === 'checkbox' ||
      role === 'switch' ||
      target === submit;
    if (!movable) return;
  } else {
    return;
  }

  e.preventDefault();
  const fields = getFocusable(form, FIELD);

  if (target === submit) {
    const last = fields.at(-1);
    if (e.key === 'ArrowUp' && last) focusElement(last);
    return;
  }

  const index = fields.indexOf(target);
  const next = e.key === 'ArrowUp' ? fields[index - 1] : (fields[index + 1] ?? submit);
  if (next) focusElement(next);
}
