"use client";

import { useState } from "react";
import { OshiFilter } from "@/components/oshi-filter";
import { OshiDot } from "@/components/oshi-mark";
import { ListHeading } from "@/components/ui/list-row";
import { DeadlineRow } from "@/components/deadline-row";
import { DaySheet } from "@/components/day-sheet";
import { ReleaseTimeline } from "@/components/release-timeline";
import { dayKey } from "@/lib/calendar";
import { dayLabel, shortDate, weekdayLabel } from "@/lib/events";
import { cn } from "@/lib/utils";
import { startOfThisWeek } from "@/lib/oshi";
import { useNow } from "@/lib/use-now";
import { rememberOshi } from "@/lib/remember-oshi";
import type { OshiView } from "@/lib/oshi";

// 月単位だと月末に先の予定が切れる。今週から5週間なら、いつ開いても先が見える
const WEEKS = 5;
const DEADLINES_SHOWN = 3;

export function CalendarScreen({
  view,
  today,
  initialOshiId,
}: {
  view: OshiView;
  today: Date;
  initialOshiId: string | null;
}) {
  const now = useNow(today);
  const [selectedId, setSelectedId] = useState<string | null>(initialOshiId);
  const [openDay, setOpenDay] = useState<string | null>(null);

  function select(id: string | null) {
    setSelectedId(id);
    rememberOshi(id);
  }

  const events = selectedId ? view.events.filter((e) => e.oshi.id === selectedId) : view.events;
  const milestones = selectedId
    ? view.milestones.filter((m) => m.oshi.id === selectedId)
    : view.milestones;

  const start = startOfThisWeek(today);
  const todayKey = dayKey(today);
  const cells = [...Array(WEEKS * 7)].map((_, i) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = dayKey(date);
    return {
      date,
      key,
      events: events.filter((e) => e.dayKey === key),
      hasMilestone: milestones.some(
        (m) => m.month === date.getMonth() + 1 && m.day === date.getDate(),
      ),
      isToday: key === todayKey,
      isPast: key < todayKey,
    };
  });
  const last = cells[cells.length - 1].date;

  const upcoming = events.filter((e) => e.at > now);
  const deadlines = upcoming.filter((e) => e.isDeadline).slice(0, DEADLINES_SHOWN);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      <header className="px-4 pt-2">
        <h1 className="text-large font-bold">カレンダー</h1>
        <p className="text-subhead text-fg2">投稿から自動で読み取った予定・これから{upcoming.length}件</p>
      </header>

      <OshiFilter oshi={view.oshi} selectedId={selectedId} onSelect={select} />

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 pt-6 pb-2">
        <h2 className="text-heading font-semibold">今週から{WEEKS}週間</h2>
        <span className="text-caption text-fg2">
          {shortDate(start)}〜{shortDate(last)}
        </span>
      </div>
      <div className="px-2">
        <div aria-hidden className="grid grid-cols-7 pb-1 text-center text-caption text-fg2">
          {[...Array(7)].map((_, i) => (
            <span key={i}>{weekdayLabel(new Date(2026, 1, 1 + i))}</span>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((cell) => {
            const hasDeadline = cell.events.some((e) => e.isDeadline);
            const label = [
              dayLabel(cell.date),
              cell.isToday && "今日",
              cell.events.length > 0 ? `予定${cell.events.length}件` : "予定なし",
              hasDeadline && "締切あり",
              cell.hasMilestone && "記念日",
            ]
              .filter(Boolean)
              .join("・");
            return (
              <button
                key={cell.key}
                type="button"
                aria-label={label}
                aria-current={cell.isToday ? "date" : undefined}
                onClick={() => setOpenDay(cell.key)}
                className={cn(
                  "flex min-h-14 flex-col items-center gap-1 rounded-sm pt-1 transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55",
                  openDay === cell.key && "bg-surface",
                )}
              >
                <span
                  className={cn(
                    "flex h-[30px] min-w-[30px] items-center justify-center rounded-full px-1 font-semibold",
                    cell.date.getDate() === 1 ? "text-mini" : "text-subhead",
                    cell.isToday ? "bg-brand text-on-brand" : cell.isPast ? "text-fg2" : "text-foreground",
                    // 締切の日は輪で囲む。点の色は推しのものなので、締切には使えない
                    hasDeadline && !cell.isToday && "shadow-[inset_0_0_0_1.5px_var(--c-text)]",
                  )}
                >
                  {cell.date.getDate() === 1 ? `${cell.date.getMonth() + 1}/1` : cell.date.getDate()}
                </span>
                <span aria-hidden className="flex h-1.5 gap-[3px]">
                  {cell.events.slice(0, 3).map((e) => (
                    <span key={e.id} className="oshi-dot size-1.5" style={{ background: e.oshi.color }} />
                  ))}
                  {cell.events.length === 0 && cell.hasMilestone && (
                    <span className="size-1.5 rounded-full shadow-[inset_0_0_0_1.5px_var(--c-text2)]" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div aria-hidden className="flex flex-wrap justify-center gap-x-4 gap-y-1 px-4 pt-2 text-caption text-fg2">
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-full bg-brand" />
          今日
        </span>
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-full shadow-[inset_0_0_0_1.5px_var(--c-text)]" />
          締切あり
        </span>
        <span className="flex items-center gap-2">
          <span className="size-1.5 rounded-full shadow-[inset_0_0_0_1.5px_var(--c-text2)]" />
          記念日
        </span>
        <span className="flex items-center gap-2">
          {view.oshi.slice(0, 2).map((o) => (
            <OshiDot key={o.id} color={o.color} />
          ))}
          予定（推しの色）
        </span>
      </div>

      <ListHeading>締切が近い順</ListHeading>
      {deadlines.map((event) => (
        <DeadlineRow key={event.id} event={event} now={now} onOpenDay={setOpenDay} />
      ))}
      {deadlines.length === 0 && <p className="px-4 text-subhead text-fg2">近い締切はありません。</p>}

      <ReleaseTimeline events={events} now={now} onOpenDay={setOpenDay} />

      <DaySheet
        dayKey={openDay}
        events={events}
        milestones={milestones}
        posts={[...view.posts, ...view.sourcePosts]}
        now={now}
        onClose={() => setOpenDay(null)}
      />
    </div>
  );
}
