"use client";

import { PageSheet, PageSheetContent, SheetTextButton } from "@/components/ui/page-sheet";
import { ListHeading, ROW } from "@/components/ui/list-row";
import { DeadlineTag } from "@/components/home-screen";
import { OshiMark } from "@/components/oshi-mark";
import { SaveButton } from "@/components/save-button";
import { PLATFORM_SHORT_NAME } from "@/lib/platforms";
import { dayLabel, relativeDay, sourceLabel, splitByDates, timeAgo, timeLabel } from "@/lib/events";
import { parseDayKey } from "@/lib/calendar";
import { cn } from "@/lib/utils";
import type { OshiEvent, OshiMilestone, OshiPost } from "@/lib/oshi";

/** 1日の中身。予定と記念日、そして予定を読み取った元の投稿（公式のものだけ） */
export function DaySheet({
  dayKey,
  events,
  milestones,
  posts,
  now,
  onClose,
}: {
  dayKey: string | null;
  events: OshiEvent[];
  milestones: OshiMilestone[];
  posts: OshiPost[];
  now: Date;
  onClose: () => void;
}) {
  const date = dayKey ? parseDayKey(dayKey) : null;
  const dayEvents = dayKey ? events.filter((e) => e.dayKey === dayKey) : [];
  const dayMilestones = date
    ? milestones.filter((m) => m.month === date.getMonth() + 1 && m.day === date.getDate())
    : [];
  const postById = new Map(posts.map((p) => [p.id, p]));

  // ファンの投稿は日付を読み取るだけで、画面には出さない
  const sourcePosts = [...new Set(dayEvents.map((e) => e.postId).filter((id): id is string => Boolean(id)))]
    .map((id) => postById.get(id))
    .filter((p): p is OshiPost => Boolean(p) && p!.origin === "official");

  const rel = date ? relativeDay(date, now) : null;
  const title = date ? `${rel ? `${rel}・` : ""}${dayLabel(date)}` : "";

  return (
    <PageSheet open={dayKey !== null} onOpenChange={(open) => !open && onClose()}>
      {date && (
        <PageSheetContent title={title} left={<SheetTextButton onClick={onClose}>閉じる</SheetTextButton>}>
          <div className="flex flex-col pb-[calc(var(--safe-bottom)+16px)]">
            {dayEvents.length > 0 && (
              <>
                <ListHeading>予定 {dayEvents.length}件</ListHeading>
                {dayEvents.map((event) => (
                  <div key={event.id} className="@container ml-4 border-b border-separator">
                    <div className="flex min-h-14 items-start gap-4 py-2 pr-4 @max-[17rem]:flex-col @max-[17rem]:gap-0">
                      <span className="w-12 shrink-0 pt-0.5 text-subhead font-semibold @max-[17rem]:w-auto">
                        {timeLabel(event.time)}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-body">{event.name}</span>
                        <span className="flex flex-wrap items-center gap-x-2 text-caption text-fg2">
                          <OshiMark {...event.oshi} size="sm" />
                          {event.oshi.name}・{sourceLabel(event, event.postId ? postById.get(event.postId) : undefined)}
                          {event.isDeadline && <DeadlineTag />}
                        </span>
                        {event.url && (
                          <a
                            href={event.url}
                            target="_blank"
                            rel="noreferrer"
                            className="-mb-2 flex min-h-11 items-center self-start text-subhead font-semibold"
                          >
                            ページを開く
                          </a>
                        )}
                      </span>
                    </div>
                  </div>
                ))}
              </>
            )}

            {dayMilestones.length > 0 && (
              <>
                <ListHeading>記念日</ListHeading>
                {dayMilestones.map((m) => (
                  <div key={m.id} className={ROW}>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-body">{m.name}</span>
                      <span className="flex items-center gap-2 text-caption text-fg2">
                        <OshiMark {...m.oshi} size="sm" />
                        {m.oshi.name}
                      </span>
                    </span>
                  </div>
                ))}
              </>
            )}

            {dayEvents.length === 0 && dayMilestones.length === 0 && (
              <p className="px-4 pt-6 text-subhead text-fg2">
                この日の予定はまだありません。推しの投稿に日付が出てきたら、自動でここに入ります。
              </p>
            )}

            {sourcePosts.length > 0 && (
              <>
                <ListHeading>読み取り元の投稿</ListHeading>
                {sourcePosts.map((post) => (
                  <div key={post.id} className={cn(ROW, "items-start")}>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="text-caption text-fg2">
                        {post.authorName ?? post.oshi.name}・{PLATFORM_SHORT_NAME[post.platform]}・
                        {timeAgo(post.postedAt, now)}
                      </span>
                      <p className="text-body [overflow-wrap:anywhere] whitespace-pre-wrap">
                        {splitByDates(post.text ?? "").map((part, i) =>
                          part.isDate ? (
                            // 読み取った日付に推しの色の下線を引く（色は線だけに使う）
                            <span key={i} className="oshi-marker font-semibold" style={{ "--oshi": post.oshi.color } as React.CSSProperties}>
                              {part.text}
                            </span>
                          ) : (
                            <span key={i}>{part.text}</span>
                          ),
                        )}
                      </p>
                      {post.permalink && (
                        <a
                          href={post.permalink}
                          target="_blank"
                          rel="noreferrer"
                          className="-my-2 flex min-h-11 items-center self-start text-subhead font-semibold"
                        >
                          {PLATFORM_SHORT_NAME[post.platform]}で開く
                        </a>
                      )}
                    </span>
                    <SaveButton postId={post.id} initialSaved={post.saved} />
                  </div>
                ))}
              </>
            )}
          </div>
        </PageSheetContent>
      )}
    </PageSheet>
  );
}
