import * as React from "react";
import { cn } from "@/lib/utils";

/** 一覧の行。仕切り線は左を16あけて、文字の頭にそろえる（iOS の一覧と同じ） */
export const ROW =
  "ml-4 flex min-h-14 items-center gap-4 border-b border-separator py-2 pr-4 text-left";
export const PRESSABLE = "w-[calc(100%-16px)] transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55";

export function ListHeading({
  children,
  action,
  className,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-h-11 items-end justify-between gap-4 px-4 pt-6 pb-2", className)}>
      <h2 className="text-caption font-semibold text-fg2">{children}</h2>
      {action}
    </div>
  );
}

export function Chevron() {
  return (
    <svg aria-hidden width="8" height="14" viewBox="0 0 8 14" className="shrink-0 text-fg2">
      <path d="M1 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PlusIcon({ size = 12 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 12 12" className="shrink-0">
      <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** スイッチの見た目だけ。押せる範囲は行全体にする */
export function SwitchVisual({ on, disabled }: { on: boolean; disabled?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-(--motion-fast) ease-(--ease-out)",
        disabled ? "bg-surface shadow-[inset_0_0_0_1px_var(--c-separator)]" : on ? "bg-brand" : "bg-switch-off",
      )}
    >
      <span
        className={cn(
          "absolute top-[2px] size-[27px] rounded-full transition-[left] duration-(--motion-fast) ease-(--ease-out)",
          // ダークではオンの地が白に近いので、つまみを暗くして見分けられるようにする
          disabled ? "bg-switch-off" : on ? "bg-on-brand shadow-[0_1px_3px_rgb(0_0_0/0.25)]" : "bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)]",
          on ? "left-[22px]" : "left-[2px]",
        )}
      />
    </span>
  );
}

/** 「＋ 推しを追加」のような、一覧の最後に置く追加の行 */
export function PlusRow({ label, ...props }: { label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={cn(ROW, PRESSABLE, "font-semibold")} {...props}>
      <PlusIcon />
      <span className="flex-1 text-body">{label}</span>
    </button>
  );
}
