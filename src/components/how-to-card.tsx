"use client";

import { useState, useSyncExternalStore } from "react";

/** 推しを追加したあとのホームに、1回だけ出す使い方。次の予定より下に置き、いちばん大事な所は隠さない。
 * 友達と家族に使ってもらったとき「使い方がわかりにくい」と言われたので、
 * はじめの説明（何のアプリか）とは別に、どこを押せばいいかだけを3行で伝える */

const SEEN_KEY = "sukilog.howto.seen";

export function forgetHowTo(): void {
  try {
    localStorage.removeItem(SEEN_KEY);
  } catch {
    // 消せなくても実害はない
  }
}

// サーバー側では見た扱いにして、読み込み直後に一瞬だけ出て消えるのを防ぐ
function useAlreadySeen(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return localStorage.getItem(SEEN_KEY) !== null;
      } catch {
        return true;
      }
    },
    () => true,
  );
}

const STEPS = [
  ["予定を押す", "日付と、読み取った元の投稿が見られます"],
  ["カレンダー", "5週間先までの予定と締切が並びます"],
  ["マイページ", "推しの色や、予定を集める場所を変えられます"],
] as const;

export function HowToCard() {
  const alreadySeen = useAlreadySeen();
  const [closed, setClosed] = useState(false);
  if (alreadySeen || closed) return null;

  function close() {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // 保存できなくても閉じる
    }
    setClosed(true);
  }

  return (
    <section aria-labelledby="howto-title" className="mx-4 mt-6 flex flex-col gap-2 rounded-lg bg-surface p-4">
      <div className="-mt-2 flex items-center justify-between gap-2">
        <h2 id="howto-title" className="text-body font-semibold">
          使い方は3つだけ
        </h2>
        <button
          type="button"
          onClick={close}
          className="-mr-2 flex min-h-11 items-center px-2 text-subhead font-semibold transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55"
        >
          わかった
        </button>
      </div>
      <ol className="flex flex-col gap-2">
        {STEPS.map(([what, result], i) => (
          <li key={what} className="flex items-start gap-2 text-subhead">
            <span
              aria-hidden
              className="flex size-6 shrink-0 items-center justify-center rounded-full text-caption font-semibold shadow-[inset_0_0_0_1.5px_var(--c-text)]"
            >
              {i + 1}
            </span>
            <span>
              <span className="font-semibold">{what}</span>
              <span className="text-fg2">：{result}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
