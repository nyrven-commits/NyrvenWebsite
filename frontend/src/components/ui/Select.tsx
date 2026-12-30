import { useId } from 'react';
import { NyrvenSelect, type NyrvenSelectOption } from './NyrvenSelect';

export interface SelectOption extends NyrvenSelectOption {
  description?: string;
}

export interface SelectProps {
  label?: string;
  placeholder?: string;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
  className?: string;
}

/** Form-field wrapper around the shared NYRVEN dropdown. */
export function Select({
  label,
  placeholder = 'Select an option',
  options,
  value,
  onChange,
  disabled = false,
  error,
  className = '',
}: SelectProps) {
  const labelId = useId();
  const errorId = useId();

  return (
    <div className={`flex flex-col gap-xs ${className}`}>
      {label ? (
        <span
          id={labelId}
          className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
        >
          {label}
        </span>
      ) : null}
      <NyrvenSelect
        options={options}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
        invalid={Boolean(error)}
        ariaLabelledBy={label ? labelId : undefined}
        ariaDescribedBy={error ? errorId : undefined}
        menuMinWidth={200}
      />
      {error ? (
        <p id={errorId} className="text-body-sm text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
