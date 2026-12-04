"use client";

import { useState } from "react";

type Option<T extends string> = { value: T; label: string };

export function SegmentedControl<T extends string>({
  label,
  options,
  defaultValue,
  onChange,
}: {
  label: string;
  options: readonly Option<T>[];
  defaultValue: T;
  onChange?: (value: T) => void;
}) {
  const [value, setValue] = useState(defaultValue);

  return (
    <div role="group" aria-label={label} className="flex flex-1 rounded-full bg-segment p-1">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => {
              setValue(option.value);
              onChange?.(option.value);
            }}
            className={`min-h-11 flex-1 rounded-full px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-primary ${
              selected ? "bg-surface text-ink shadow-sm" : "text-ink-2"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
