"use client";

import { OshiMark } from "@/components/oshi-mark";
import type { Oshi } from "@/lib/oshi";

function CheckMark() {
  return (
    <svg aria-hidden width="12" height="12" viewBox="0 0 14 14">
      <path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 推しで絞り込む横並びのボタン。選んだものをもう一度押すと「すべて」に戻る */
export function OshiFilter({
  oshi,
  selectedId,
  onSelect,
}: {
  oshi: Oshi[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  // 推しが1人なら絞り込む意味がないので、ボタンの列ごと出さない
  if (oshi.length < 2) return null;

  const chips = [{ id: null, name: "すべて", oshi: null as Oshi | null }, ...oshi.map((o) => ({ id: o.id, name: o.name, oshi: o }))];

  return (
    <div
      role="group"
      aria-label="推しで絞り込む"
      className="flex gap-2 overflow-x-auto px-4 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {chips.map((chip) => {
        const on = selectedId === chip.id;
        return (
          <button
            key={chip.id ?? "all"}
            type="button"
            aria-pressed={on}
            onClick={() => onSelect(on && chip.id !== null ? null : chip.id)}
            // 見た目は32pxの高さ、押せる範囲は44px
            className="flex min-h-11 shrink-0 items-center transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55"
          >
            <span
              className={
                "flex min-h-8 items-center gap-2 rounded-full px-4 text-subhead font-medium whitespace-nowrap " +
                (on ? "bg-brand text-on-brand" : "text-foreground shadow-[inset_0_0_0_1px_var(--c-separator)]")
              }
            >
              {on && <CheckMark />}
              {chip.oshi && (
                <OshiMark color={chip.oshi.color} avatarUrl={chip.oshi.avatarUrl} initial={chip.oshi.initial} />
              )}
              {chip.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
