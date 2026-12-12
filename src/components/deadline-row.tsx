"use client";

import { DeadlineTag } from "@/components/home-screen";
import { OshiMark } from "@/components/oshi-mark";
import { PRESSABLE, ROW } from "@/components/ui/list-row";
import { shortCountdown, shortDate, timeLabel } from "@/lib/events";
import { cn } from "@/lib/utils";
import type { OshiEvent } from "@/lib/oshi";

/** 締切の行。黒塗りのバッジは使わず、「締切」の枠付き文字と残り時間で示す */
export function DeadlineRow({
  event,
  now,
  onOpenDay,
}: {
  event: OshiEvent;
  now: Date;
  onOpenDay: (dayKey: string) => void;
}) {
  return (
    <button type="button" onClick={() => onOpenDay(event.dayKey)} className={cn(ROW, PRESSABLE, "items-start")}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body">{event.name}</span>
        <span className="flex flex-wrap items-center gap-x-2 text-caption text-fg2">
          <OshiMark {...event.oshi} size="sm" />
          {event.oshi.name}・{shortDate(event.date)} {timeLabel(event.time)}
          <DeadlineTag />
        </span>
      </span>
      <span className="shrink-0 text-subhead font-semibold">{shortCountdown(event.at, now)}</span>
    </button>
  );
}
