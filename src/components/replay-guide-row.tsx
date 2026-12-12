"use client";

import { forgetFirstRun } from "@/components/first-run-guide";
import { forgetHowTo } from "@/components/how-to-card";
import { Chevron, PRESSABLE, ROW } from "@/components/ui/list-row";
import { cn } from "@/lib/utils";

/** 使い方をもう一度見るための行。見終わった印を消して開き直す */
export function ReplayGuideRow() {
  return (
    <button
      type="button"
      onClick={() => {
        forgetFirstRun();
        forgetHowTo();
        window.location.href = "/";
      }}
      className={cn(ROW, PRESSABLE)}
    >
      <span className="flex-1 text-body">はじめの説明と使い方をもう一度見る</span>
      <Chevron />
    </button>
  );
}
