"use client";

import { useState, useSyncExternalStore } from "react";
import { GuideExample } from "@/components/guide-example";
import { AddOshiButton } from "@/components/add-oshi-sheet";
import { PRIMARY } from "@/components/oshi-search";

/** 初めて開いた人に、最初の1回だけ出す説明。
 * 1枚で「何のアプリか」を伝え、「はじめる」でそのまま推しの追加に進む。
 * 審査や初見の人が開いたとき、説明を探さなくても一度は目に入る */

const SEEN_KEY = "sukilog.guide.seen";

/** 「もう見た」印を消す。マイページから説明を開き直すのに使う */
export function forgetFirstRun(): void {
  try {
    localStorage.removeItem(SEEN_KEY);
  } catch {
    // 消せなくても実害はない
  }
}

/** 「もう見た」かどうか。サーバー側では見た扱いにして、画面に出さない。
 * そうしないと、読み込み直後に一瞬だけ説明が出てから消える */
function useAlreadySeen(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return localStorage.getItem(SEEN_KEY) !== null;
      } catch {
        // プライベートモードなどで読めない時は、出さない方を選ぶ（毎回出ると邪魔なので）
        return true;
      }
    },
    () => true,
  );
}

export function FirstRunGuide({ hasOshi }: { hasOshi: boolean }) {
  const alreadySeen = useAlreadySeen();
  const [done, setDone] = useState(false);

  function start() {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // 保存できなくても閉じる。次回また出るが、閉じられない方が困る
    }
    setDone(true);
  }

  // 推しがまだいない人は、そのまま追加のシートへ
  if (done) return hasOshi ? null : <AddOshiButton defaultOpen />;
  if (alreadySeen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-title"
      className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-background px-4 pt-[calc(var(--safe-top)+16px)] pb-[calc(var(--safe-bottom)+16px)]"
    >
      <p className="text-body font-semibold">スキログ</p>
      <div className="flex flex-1 flex-col justify-center py-6">
        <GuideExample today={new Date()} />
      </div>
      <div className="flex flex-col gap-2">
        <h1 id="guide-title" className="text-large font-bold">
          推しの予定が
          <br />
          勝手に集まる
        </h1>
        <p className="text-body text-fg2">
          YouTube・X・公式サイトの投稿から日付を読み取って、カレンダーに並べます。あなたが入力する必要はありません。
        </p>
        <button type="button" onClick={start} className={PRIMARY + " mt-4"} autoFocus>
          はじめる
        </button>
        <p className="text-center text-caption text-fg2">名前を入れるだけ・約30秒</p>
      </div>
    </div>
  );
}
