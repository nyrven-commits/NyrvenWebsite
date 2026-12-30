import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';

export interface NyrvenSelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
  /** Renders a thin divider above this option (ignored for the first option). */
  separatorBefore?: boolean;
}

export interface NyrvenSelectProps {
  id?: string;
  options: NyrvenSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Visual density: `md` (default, 40px) or `sm` (36px). */
  size?: 'sm' | 'md';
  invalid?: boolean;
  className?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  menuMaxHeight?: number;
  /** Optional class overrides for menu width behaviour: match trigger (default) or content. */
  menuMinWidth?: number;
}

interface MenuPosition {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * NYRVEN design-system dropdown. The menu mounts in a portal with fixed
 * positioning so it is never clipped by overflow containers or stacking
 * contexts. Keyboard model follows the WAI-ARIA combobox/listbox pattern:
 * ArrowUp/Down, Home/End, Enter/Space, Escape, Tab, and type-ahead; focus
 * stays on the trigger and the highlighted option is exposed via
 * aria-activedescendant.
 */
export function NyrvenSelect({
  id,
  options,
  value,
  onChange,
  placeholder = 'Select...',
  disabled = false,
  size = 'md',
  invalid = false,
  className = '',
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  menuMaxHeight = 288,
  menuMinWidth,
}: NyrvenSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();
  const typeaheadRef = useRef<{ query: string; timer: number | null }>({ query: '', timer: null });

  const enabledIndexes = useMemo(
    () => options.map((opt, index) => (opt.disabled ? -1 : index)).filter((index) => index >= 0),
    [options],
  );
  const selectedIndex = useMemo(
    () => options.findIndex((opt) => opt.value === value),
    [options, value],
  );
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const optionId = (index: number) => `${listboxId}-opt-${index}`;

  const firstEnabled = () => (enabledIndexes.length > 0 ? enabledIndexes[0] : -1);
  const lastEnabled = () => (enabledIndexes.length > 0 ? enabledIndexes[enabledIndexes.length - 1] : -1);

  const preferredActiveIndex = useCallback(() => {
    if (selectedIndex >= 0 && !options[selectedIndex]?.disabled) return selectedIndex;
    return firstEnabled();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, selectedIndex, enabledIndexes]);

  const moveActive = useCallback(
    (direction: 1 | -1) => {
      if (enabledIndexes.length === 0) return;
      const currentPos = enabledIndexes.indexOf(activeIndex);
      if (currentPos < 0) {
        setActiveIndex(direction === 1 ? enabledIndexes[0] : enabledIndexes[enabledIndexes.length - 1]);
        return;
      }
      const nextPos = (currentPos + direction + enabledIndexes.length) % enabledIndexes.length;
      setActiveIndex(enabledIndexes[nextPos]);
    },
    [activeIndex, enabledIndexes],
  );

  const openMenu = useCallback(
    (index?: number) => {
      if (disabled) return;
      setActiveIndex(index !== undefined ? index : preferredActiveIndex());
      setMenuPos(null);
      setOpen(true);
    },
    [disabled, preferredActiveIndex],
  );

  const closeMenu = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    setMenuPos(null);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  const commitOption = useCallback(
    (index: number) => {
      const option = options[index];
      if (!option || option.disabled) return;
      if (option.value !== value) onChange(option.value);
      closeMenu(true);
    },
    [closeMenu, onChange, options, value],
  );

  /* ── Portal positioning ──────────────────────────────────────────────── */

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 6;
    const margin = 8;

    const width = clamp(
      Math.max(rect.width, menuMinWidth ?? 0),
      Math.min(160, vw - margin * 2),
      vw - margin * 2,
    );
    const menu = menuRef.current;
    const naturalHeight = menu
      ? Math.min(menu.scrollHeight, menuMaxHeight)
      : menuMaxHeight;

    const spaceBelow = Math.max(0, vh - rect.bottom - gap - margin);
    const spaceAbove = Math.max(0, rect.top - gap - margin);
    const placement: 'bottom' | 'top' =
      naturalHeight > spaceBelow && spaceAbove > spaceBelow ? 'top' : 'bottom';
    const available = placement === 'bottom' ? spaceBelow : spaceAbove;
    const maxHeight = Math.max(56, Math.min(menuMaxHeight, available));
    const height = Math.min(naturalHeight, maxHeight);

    const left = clamp(rect.left, margin, Math.max(margin, vw - width - margin));
    const top =
      placement === 'bottom'
        ? rect.bottom + gap
        : Math.max(margin, rect.top - gap - height);

    setMenuPos((prev) => {
      if (
        prev &&
        prev.left === left &&
        prev.top === top &&
        prev.width === width &&
        prev.maxHeight === maxHeight &&
        prev.placement === placement
      ) {
        return prev;
      }
      return { left, top, width, maxHeight, placement };
    });
  }, [menuMaxHeight, menuMinWidth]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    if (!menu) return;
    const observer = new ResizeObserver(() => updatePosition());
    observer.observe(menu);
    return () => observer.disconnect();
  }, [open, updatePosition]);

  /* ── Outside click, scroll/resize tracking, keyboard isolation ───────── */

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
      setMenuPos(null);
    };
    const onReposition = () => updatePosition();
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, updatePosition]);

  useEffect(
    () => () => {
      if (typeaheadRef.current.timer !== null) {
        window.clearTimeout(typeaheadRef.current.timer);
      }
    },
    [],
  );

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const node = menuRef.current?.querySelector<HTMLElement>(`[data-option-index="${activeIndex}"]`);
    node?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, menuPos?.maxHeight]);

  /* ── Keyboard handling ───────────────────────────────────────────────── */

  const handleTypeahead = useCallback(
    (key: string) => {
      const state = typeaheadRef.current;
      if (state.timer !== null) window.clearTimeout(state.timer);
      state.query += key.toLowerCase();
      state.timer = window.setTimeout(() => {
        state.query = '';
        state.timer = null;
      }, 500);

      // Start searching after the current highlight (or from the top).
      const startPos = enabledIndexes.indexOf(activeIndex);
      const ordered = [
        ...enabledIndexes.slice(startPos + 1),
        ...enabledIndexes.slice(0, startPos + 1),
      ];
      const singleCharRepeat = state.query.length === 1;
      const match = ordered.find((index) => {
        const label = options[index].label.toLowerCase();
        return singleCharRepeat
          ? label.startsWith(state.query) && index !== activeIndex
          : label.startsWith(state.query);
      });
      if (match !== undefined) setActiveIndex(match);
    },
    [activeIndex, enabledIndexes, options],
  );

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const { key } = event;

    if (!open) {
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        event.preventDefault();
        openMenu(key === 'ArrowUp' ? lastEnabled() : preferredActiveIndex());
      } else if (key === 'Home') {
        event.preventDefault();
        openMenu(firstEnabled());
      } else if (key === 'End') {
        event.preventDefault();
        openMenu(lastEnabled());
      }
      // Enter/Space fall through to the button's native click activation.
      return;
    }

    switch (key) {
      case 'ArrowDown':
        event.preventDefault();
        moveActive(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        moveActive(-1);
        break;
      case 'Home':
        event.preventDefault();
        setActiveIndex(firstEnabled());
        break;
      case 'End':
        event.preventDefault();
        setActiveIndex(lastEnabled());
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (activeIndex >= 0) commitOption(activeIndex);
        else closeMenu(true);
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        break;
      case 'Tab':
        closeMenu(false);
        break;
      default:
        if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault();
          handleTypeahead(key);
        }
        break;
    }
  };

  const heightClass = size === 'sm' ? 'h-9 px-2.5 text-[12.5px]' : 'h-10 px-3 text-[13px]';
  const hasValue = Boolean(selected);

  const triggerClass = [
    'group relative flex w-full items-center justify-between gap-2 rounded-md border text-left font-body transition-[border-color,background-color,box-shadow] duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan/70 focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface',
    heightClass,
    disabled
      ? 'cursor-not-allowed border-light-border bg-light-background opacity-50 dark:border-dark-border dark:bg-dark-background-elevated'
      : invalid
        ? open
          ? 'border-spectral-red/80 bg-light-surface-raised shadow-[0_0_0_3px_rgba(255,77,109,0.14)] dark:bg-dark-surface-raised'
          : 'border-spectral-red/60 bg-light-background hover:border-spectral-red/80 dark:border-spectral-red/60 dark:bg-dark-background-elevated dark:hover:border-spectral-red/80'
        : open
          ? 'border-accent-cyan/70 bg-light-surface-raised shadow-[0_0_0_3px_rgba(54,215,232,0.14)] dark:bg-dark-surface-raised'
          : 'border-light-border bg-light-background hover:border-light-border-strong hover:bg-light-surface-raised/70 dark:border-dark-border dark:bg-dark-background-elevated dark:hover:border-dark-border-strong dark:hover:bg-dark-surface-raised/60',
    className,
  ].join(' ');

  const activeOptionId =
    open && activeIndex >= 0 && activeIndex < options.length ? optionId(activeIndex) : undefined;

  const popup = open
    ? createPortal(
        <div
          ref={menuRef}
          data-nyrven-select-menu=""
          data-placement={menuPos?.placement ?? 'bottom'}
          style={{
            position: 'fixed',
            left: menuPos?.left ?? -9999,
            top: menuPos?.top ?? -9999,
            width: menuPos?.width ?? 200,
            maxHeight: menuPos?.maxHeight ?? menuMaxHeight,
            zIndex: 120,
            transformOrigin: menuPos?.placement === 'top' ? 'bottom center' : 'top center',
            visibility: menuPos ? 'visible' : 'hidden',
          }}
          className="nyrven-select-menu overflow-y-auto overscroll-contain rounded-lg border border-light-border-strong bg-light-surface p-1.5 shadow-[0_18px_44px_-10px_rgba(0,0,0,0.28),0_2px_8px_rgba(0,0,0,0.06)] dark:border-dark-border-strong dark:bg-[#141820] dark:shadow-[0_26px_60px_-12px_rgba(0,0,0,0.72),0_0_0_1px_rgba(255,255,255,0.03)]"
        >
          <div
            id={listboxId}
            role="listbox"
            aria-labelledby={ariaLabelledBy}
            aria-label={ariaLabelledBy ? undefined : ariaLabel}
          >
            {options.length === 0 ? (
              <div className="px-2.5 py-2 font-body text-[12.5px] text-light-text-muted dark:text-dark-text-muted">
                No options available
              </div>
            ) : (
              options.map((opt, index) => {
                const isSelected = opt.value === value;
                const isActive = index === activeIndex;
                return (
                  <div key={opt.value} role="presentation">
                    {opt.separatorBefore && index > 0 ? (
                      <div
                        role="separator"
                        aria-hidden="true"
                        className="my-1 h-px bg-light-border dark:bg-dark-border"
                      />
                    ) : null}
                    <button
                      id={optionId(index)}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      data-option-index={index}
                      aria-selected={isSelected}
                      aria-disabled={opt.disabled || undefined}
                      disabled={opt.disabled}
                      onPointerDown={(event) => event.preventDefault()}
                      onPointerMove={() => {
                        if (!opt.disabled && activeIndex !== index) setActiveIndex(index);
                      }}
                      onClick={() => commitOption(index)}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left font-body text-[13px] leading-snug transition-colors duration-100 focus:outline-none ${
                        opt.disabled
                          ? 'cursor-not-allowed text-light-text-muted opacity-50 dark:text-dark-text-muted'
                          : isSelected
                            ? isActive
                              ? 'bg-accent-cyan/[0.16] font-medium text-accent-cyan'
                              : 'bg-accent-cyan/[0.10] font-medium text-accent-cyan dark:bg-accent-cyan/[0.12]'
                            : isActive
                              ? 'bg-light-surface-raised text-light-on-surface dark:bg-white/[0.07] dark:text-dark-on-surface'
                              : 'text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{opt.label}</span>
                        {opt.description ? (
                          <span
                            className={`mt-0.5 block text-[11.5px] font-normal leading-snug ${
                              isSelected && !opt.disabled
                                ? 'text-accent-cyan/75'
                                : 'text-light-text-muted dark:text-dark-text-muted'
                            }`}
                          >
                            {opt.description}
                          </span>
                        ) : null}
                      </span>
                      {isSelected ? (
                        <span
                          className="material-symbols-outlined shrink-0 text-[16px]"
                          aria-hidden="true"
                        >
                          check
                        </span>
                      ) : null}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>,
        document.body,
      )
    : null;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={activeOptionId}
        aria-label={ariaLabelledBy ? undefined : ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        onClick={() => {
          if (open) closeMenu(false);
          else openMenu();
        }}
        onKeyDown={handleKeyDown}
        className={triggerClass}
      >
        <span
          className={`min-w-0 flex-1 truncate ${
            hasValue
              ? 'text-light-on-surface dark:text-dark-on-surface'
              : 'text-light-text-muted dark:text-dark-text-muted'
          }`}
        >
          {selected ? selected.label : placeholder}
        </span>
        <span
          className={`material-symbols-outlined shrink-0 text-[18px] transition-transform duration-200 ${
            open
              ? 'rotate-180 text-accent-cyan'
              : disabled
                ? 'text-light-text-muted dark:text-dark-text-muted'
                : 'text-light-text-muted group-hover:text-light-on-surface dark:text-dark-text-muted dark:group-hover:text-dark-on-surface'
          }`}
          aria-hidden="true"
        >
          expand_more
        </span>
      </button>
      {popup}
    </>
  );
}
