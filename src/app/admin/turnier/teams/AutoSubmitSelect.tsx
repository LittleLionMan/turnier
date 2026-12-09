"use client";

import { useRef } from "react";

type Option = {
  value: string;
  label: string;
};

type AutoSubmitSelectProps = {
  action: (formData: FormData) => Promise<void>;
  label: string;
  value: string;
  options: Option[];
  className?: string;
};

export function AutoSubmitSelect({ action, label, value, options, className }: AutoSubmitSelectProps) {
  const formRef = useRef<HTMLFormElement>(null);

  return (
      <form key={value} ref={formRef} action={action} className={className}>
      <select
        name="target"
        aria-label={label}
        defaultValue={value}
        onChange={() => formRef.current?.requestSubmit()}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="knopf knopf-zweit knopf-klein">
          Übernehmen
        </button>
      </noscript>
    </form>
  );
}
