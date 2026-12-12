"use client";

import { useTransition } from "react";
import { refreshAll } from "@/app/actions";

/** 自動更新は3時間おきなので、待ちきれない時のための手動更新。
 * ボタンを別に置かず、更新時刻の文字そのものを押せるようにしている */
export function RefreshButton({ label }: { label: string }) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => refreshAll())}
      aria-label={pending ? "更新しています" : `${label}。押すと今すぐ更新`}
      // 文の途中に置くので見た目は1行のまま、押せる高さだけ44pxにする
      className="-my-3 inline-flex min-h-11 items-center gap-1 align-middle text-inherit transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55"
    >
      {pending ? "更新しています…" : label}
      <svg aria-hidden width="13" height="13" viewBox="0 0 16 16" className={pending ? "animate-spin" : ""}>
        <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
