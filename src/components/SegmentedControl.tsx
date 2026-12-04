"use client";

import { useState } from "react";
import { segmentClass, segmentGroupClass } from "./segmented";

type Option<T extends string> = { value: T; label: string };

/** Segmented control with local state (Mías/Todos, Día/Semana). */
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
    <div role="group" aria-label={label} className={segmentGroupClass}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => {
            setValue(option.value);
            onChange?.(option.value);
          }}
          className={segmentClass(option.value === value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
