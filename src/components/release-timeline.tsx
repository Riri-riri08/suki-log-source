"use client";

import { OshiMark } from "@/components/oshi-mark";
import { ListHeading } from "@/components/ui/list-row";
import { shortCountdown, shortDate, timeLabel } from "@/lib/events";
import type { OshiEvent } from "@/lib/oshi";

// 同時に出すのは2件まで。それ以上は縦に長くなるだけで追えない
const GROUPS_SHOWN = 2;

/** 同じリリース（アルバム・舞台など）に属する予定を1本の流れにまとめる。
 * 「今どの段階か」が分かると、次に何を逃してはいけないかも分かる */
export function ReleaseTimeline({
  events,
  now,
  onOpenDay,
}: {
  events: OshiEvent[];
  now: Date;
  onOpenDay: (dayKey: string) => void;
}) {
  const byRelease = new Map<string, OshiEvent[]>();
  for (const event of events) {
    if (!event.releaseName) continue;
    const list = byRelease.get(event.releaseName);
    if (list) list.push(event);
    else byRelease.set(event.releaseName, [event]);
  }

  const groups = [...byRelease.entries()]
    // 全部終わったリリースは出さない
    .filter(([, list]) => list.some((e) => e.at > now))
    .slice(0, GROUPS_SHOWN);

  if (groups.length === 0) return null;

  return (
    <>
      {groups.map(([name, list]) => {
        const steps = [...list].sort((a, b) => a.at.getTime() - b.at.getTime());
        const currentIndex = steps.findIndex((e) => e.at > now);
        const oshi = steps[0].oshi;

        return (
          <section key={name}>
            <ListHeading>リリースまでの流れ</ListHeading>
            <div className="px-4 pb-2">
              <div className="flex flex-wrap items-center gap-x-2 text-caption text-fg2">
                <OshiMark {...oshi} size="sm" />
                {oshi.name}
              </div>
              <h3 className="text-heading font-semibold">{name}</h3>
            </div>

            {steps.map((step, i) => {
              const done = step.at <= now;
              const current = i === currentIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => onOpenDay(step.dayKey)}
                  aria-current={current ? "step" : undefined}
                  className="flex w-full gap-4 px-4 text-left transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55"
                >
                  {/* 推しの色は線と点だけに使う */}
                  <span aria-hidden className="flex w-4 shrink-0 flex-col items-center">
                    <span
                      className="mt-1 size-4 rounded-full"
                      style={{
                        background: done ? oshi.color : "var(--c-bg)",
                        boxShadow: done ? "none" : `inset 0 0 0 ${current ? 4 : 2}px ${current ? oshi.color : "var(--c-separator)"}`,
                      }}
                    />
                    <span
                      className="min-h-6 w-0.5 flex-1"
                      style={{
                        background: i === steps.length - 1 ? "transparent" : done ? oshi.color : "var(--c-separator)",
                      }}
                    />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col pb-4">
                    <span className={current ? "text-body font-semibold" : "text-body"}>{step.name}</span>
                    <span className="text-caption text-fg2">
                      {shortDate(step.date)} {step.time ? timeLabel(step.time) : ""}
                      {done ? "・おわり" : ""}
                    </span>
                  </span>
                  {!done && <span className="shrink-0 pt-0.5 text-subhead font-semibold">{shortCountdown(step.at, now)}</span>}
                </button>
              );
            })}
            <p className="px-4 text-caption text-fg2">同じ作品について書かれた投稿を、ひとつの流れにまとめました。</p>
          </section>
        );
      })}
    </>
  );
}
