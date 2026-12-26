interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Nama aksesibel untuk pembaca layar. */
  label: string;
  id?: string;
  disabled?: boolean;
}

/** Sakelar on/off standar dengan aksesibilitas role="switch". */
export function Switch({ checked, onChange, label, id, disabled = false }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        checked
          ? 'bg-accent border-accent'
          : 'bg-slate-300 dark:bg-slate-700 border-transparent'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}
