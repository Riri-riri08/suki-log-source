"use client";

import { useState } from "react";
import Link from "next/link";
import { OshiFilter } from "@/components/oshi-filter";
import { OshiMark } from "@/components/oshi-mark";
import { DaySheet } from "@/components/day-sheet";
import { AddOshiButton } from "@/components/add-oshi-sheet";
import { RefreshButton } from "@/components/refresh-button";
import { HowToCard } from "@/components/how-to-card";
import { countdown, dayLabel, eventKind, relativeDay, timeAgo, timeLabel } from "@/lib/events";
import { useNow } from "@/lib/use-now";
import { rememberOshi } from "@/lib/remember-oshi";
import type { OshiEvent, OshiView } from "@/lib/oshi";

const WEEK_DAYS = 7;
const DEADLINE_SOON_DAYS = 3;

function ClockIcon() {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 20 20">
      <circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10 5.5V10l3 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 20 20">
      <path d="M10 3v14M3 10h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/** 「締切」の枠付き文字。黒塗りのバッジは使わない */
export function DeadlineTag() {
  return (
    <span className="rounded-full px-2 font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--c-text)]">
      締切
    </span>
  );
}

/** 小さなまとまりのラベル（13 Semibold・補助色） */
function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <h2 className={"px-4 pb-2 text-caption font-semibold text-fg2 " + (className ?? "")}>{children}</h2>;
}

function leftLabel(at: Date, now: Date): string {
  return countdown(at, now)
    .map((p) => `${Number(p.value)}${p.unit}`)
    .join("");
}

/** 1件の予定の行。文字を大きくしている人には「時刻｜予定名」を縦に積む */
export function EventRow({ event, onOpen }: { event: OshiEvent; onOpen: () => void }) {
  return (
    <div className="@container ml-4 border-b border-separator">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-14 w-full items-center gap-4 py-2 pr-4 text-left transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55 @max-[17rem]:flex-col @max-[17rem]:items-start @max-[17rem]:gap-0"
      >
        <span className="w-12 shrink-0 text-subhead font-semibold @max-[17rem]:w-auto">{timeLabel(event.time)}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body">{event.name}</span>
          <span className="flex flex-wrap items-center gap-x-2 text-caption text-fg2">
            <OshiMark {...event.oshi} size="sm" />
            {event.oshi.name}
            {event.isDeadline && <DeadlineTag />}
          </span>
        </span>
      </button>
    </div>
  );
}

export function HomeScreen({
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
  const upcoming = events.filter((e) => e.at > now);
  const next = upcoming[0];
  const soonDeadline = upcoming.find(
    (e) => e.isDeadline && e !== next && e.at.getTime() - now.getTime() < DEADLINE_SOON_DAYS * 86_400_000,
  );

  const weekEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + WEEK_DAYS);
  const weekEvents = upcoming.filter((e) => e.at < weekEnd);
  const days = [...new Set(weekEvents.map((e) => e.dayKey))].map((key) => ({
    key,
    items: weekEvents.filter((e) => e.dayKey === key),
  }));

  const updated = view.lastFetchedAt ? `${timeAgo(view.lastFetchedAt, now)}に自動で更新` : "まだ更新していません";
  const allPosts = [...view.posts, ...view.sourcePosts];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      <header className="flex items-end justify-between gap-4 px-4 pt-2">
        <h1 className="text-large font-bold">ホーム</h1>
        <AddOshiButton
          trigger={
            <button
              type="button"
              aria-label="推しを追加"
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55"
            >
              <PlusIcon />
            </button>
          }
        />
      </header>
      <div className="px-4 text-subhead text-fg2">
        {dayLabel(today)}・<RefreshButton label={updated} />
      </div>

      {view.oshi.length === 0 ? (
        <EmptyHome />
      ) : (
        <>
          <OshiFilter oshi={view.oshi} selectedId={selectedId} onSelect={select} />

          {next ? (
            <>
              <SectionLabel className="pt-6">次の予定</SectionLabel>
              <div className="relative mx-4 flex flex-col gap-2 rounded-lg bg-surface p-4 transition-opacity duration-(--motion-fast) ease-(--ease-out) has-[button:active]:opacity-55">
                <div>
                  <div className="flex items-center gap-2 text-caption text-fg2">
                    <OshiMark {...next.oshi} size="sm" />
                    {next.oshi.name}
                    {eventKind(next.name) && `・${eventKind(next.name)}`}
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpenDay(next.dayKey)}
                    // カード全体を押せる範囲にする（あとで中に通知ボタンを置けるよう、カード自体はボタンにしない）
                    className="text-left text-body font-semibold after:absolute after:inset-0 after:rounded-lg"
                  >
                    {next.name}
                  </button>
                </div>
                <div className="flex flex-col">
                  <span className="text-heading font-semibold">あと{leftLabel(next.at, now)}</span>
                  <span className="text-caption text-fg2">
                    {relativeDay(next.date, now) ?? ""} {timeLabel(next.time)}・{dayLabel(next.date)}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <p className="px-4 pt-6 text-subhead text-fg2">
              これからの予定はまだありません。投稿に日付が出てきたら、自動でここに入ります。
            </p>
          )}

          {soonDeadline && (
            <button
              type="button"
              onClick={() => setOpenDay(soonDeadline.dayKey)}
              className="mx-4 mt-2 flex min-h-14 items-center gap-4 py-2 text-left transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full shadow-[inset_0_0_0_1.5px_var(--c-text)]">
                <ClockIcon />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-caption font-semibold">
                  締切 {relativeDay(soonDeadline.date, now) ?? dayLabel(soonDeadline.date)}{" "}
                  {timeLabel(soonDeadline.time)}
                </span>
                <span className="text-body">{soonDeadline.name}</span>
                <span className="flex items-center gap-2 text-caption text-fg2">
                  <OshiMark {...soonDeadline.oshi} size="sm" />
                  {soonDeadline.oshi.name}
                </span>
              </span>
            </button>
          )}

          <HowToCard />

          <div className="flex flex-wrap items-center justify-between gap-x-4 px-4 pt-6">
            <h2 className="text-heading font-semibold">これから7日</h2>
            <Link
              href={selectedId ? `/calendar?oshi=${selectedId}` : "/calendar"}
              className="flex min-h-11 items-center text-subhead font-semibold"
            >
              カレンダーで見る
            </Link>
          </div>
          {days.map((day) => {
            const date = new Date(day.items[0].date);
            const rel = relativeDay(date, now);
            return (
              <section key={day.key}>
                <SectionLabel className="pt-2">
                  {rel ? `${rel}・` : ""}
                  {dayLabel(date)}
                </SectionLabel>
                {day.items.map((event) => (
                  <EventRow key={event.id} event={event} onOpen={() => setOpenDay(event.dayKey)} />
                ))}
              </section>
            );
          })}
          {days.length === 0 && (
            <p className="p-4 text-subhead text-fg2">
              この7日間の予定はまだありません。投稿に日付が出てきたら、自動でここに入ります。
            </p>
          )}
        </>
      )}

      <DaySheet
        dayKey={openDay}
        events={events}
        milestones={view.milestones}
        posts={allPosts}
        now={now}
        onClose={() => setOpenDay(null)}
      />
    </div>
  );
}

function EmptyHome() {
  return (
    <div className="flex flex-1 flex-col px-4">
      <div className="flex flex-col items-center gap-2 pt-24 text-center">
        <svg aria-hidden width="48" height="48" viewBox="0 0 64 64">
          <rect x="8" y="12" width="48" height="44" rx="10" fill="none" stroke="currentColor" strokeWidth="3" />
          <path d="M8 24h48M20 6v12M44 6v12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <path d="M32 32v14M25 39h14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <p className="mt-4 text-heading font-semibold">まず推しを追加しましょう</p>
        <p className="max-w-[300px] text-subhead text-fg2">
          名前を入れるだけで、公式アカウントの投稿から予定を自動で集めます。
        </p>
      </div>
      {/* 親指の届く画面の下寄りに置く */}
      <div className="mt-auto pt-24">
        <AddOshiButton
          trigger={
            <button
              type="button"
              className="flex min-h-12 w-full items-center justify-center rounded-full bg-brand px-6 py-2 text-body font-semibold text-on-brand transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55"
            >
              推しを追加
            </button>
          }
        />
      </div>
    </div>
  );
}
