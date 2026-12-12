"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AddOshiButton } from "@/components/add-oshi-sheet";
import { OshiMark } from "@/components/oshi-mark";
import { Chevron, ListHeading, PlusRow, PRESSABLE, ROW } from "@/components/ui/list-row";
import { reorderTabs } from "@/app/actions";
import { cn } from "@/lib/utils";

interface OshiRow {
  id: string;
  name: string;
  color: string;
  avatarUrl: string | null;
  initial: string;
  sub: string;
}

function Arrow({ up }: { up?: boolean }) {
  return (
    <svg aria-hidden width="14" height="8" viewBox="0 0 14 8" className={up ? "rotate-180" : ""}>
      <path d="M1 1l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** マイページの推しの一覧。行を押すとその推しの設定へ。並べ替えは「並べ替え」を押したときだけ出す */
export function MyOshiList({ oshi }: { oshi: OshiRow[] }) {
  const [order, setOrder] = useState(oshi.map((o) => o.id));
  const [sorting, setSorting] = useState(false);
  const [pending, startTransition] = useTransition();
  const byId = new Map(oshi.map((o) => [o.id, o]));
  const rows = order.map((id) => byId.get(id)).filter((o): o is OshiRow => Boolean(o));

  function move(index: number, delta: number) {
    const next = [...order];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    setOrder(next);
    startTransition(() => reorderTabs(next));
  }

  return (
    <>
      <ListHeading
        action={
          rows.length > 1 && (
            <button
              type="button"
              aria-pressed={sorting}
              onClick={() => setSorting((v) => !v)}
              className="-my-2 flex min-h-11 min-w-11 items-center justify-end text-subhead font-semibold"
            >
              {sorting ? "完了" : "並べ替え"}
            </button>
          )
        }
      >
        推し
      </ListHeading>
      {rows.map((o, i) =>
        sorting ? (
          <div key={o.id} className={cn(ROW, "py-0")}>
            <OshiMark {...o} size="lg" />
            <span className="min-w-0 flex-1 text-body">{o.name}</span>
            <button
              type="button"
              aria-label={`${o.name}を上へ`}
              disabled={pending || i === 0}
              onClick={() => move(i, -1)}
              className="flex size-11 items-center justify-center disabled:text-fg2"
            >
              <Arrow up />
            </button>
            <button
              type="button"
              aria-label={`${o.name}を下へ`}
              disabled={pending || i === rows.length - 1}
              onClick={() => move(i, 1)}
              className="flex size-11 items-center justify-center disabled:text-fg2"
            >
              <Arrow />
            </button>
          </div>
        ) : (
          <Link key={o.id} href={`/mypage/oshi/${o.id}`} className={cn(ROW, PRESSABLE)}>
            <OshiMark {...o} size="lg" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-body">{o.name}</span>
              <span className="text-caption text-fg2">{o.sub}</span>
            </span>
            <Chevron />
          </Link>
        ),
      )}
      <AddOshiButton trigger={<PlusRow label="推しを追加" />} />
    </>
  );
}
