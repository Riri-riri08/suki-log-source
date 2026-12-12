import { startOfThisWeek } from "@/lib/oshi";
import { weekdayLabel } from "@/lib/events";

// 説明用の作り物。実在の推しは出さず、「何が起きるか」だけ見せる。
// 日付は実際の今週のものを使う（曜日がずれていると、作り物だと分かってしまう）
const SAMPLE_COLOR = "#1F7AE0";
const DAYS_AHEAD = 3;

/** ガイド1枚目の図。投稿 → 日付の読み取り → カレンダー、を縦に並べる */
export function GuideExample({ today }: { today: Date }) {
  const marked = new Date(today.getFullYear(), today.getMonth(), today.getDate() + DAYS_AHEAD);
  // 印を付ける日を含む週を出す。今週を出すと、月をまたいだときに印が週の外に出る
  const weekStart = startOfThisWeek(marked);
  const week = [...Array(7)].map(
    (_, i) => new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i),
  );
  const sample = `${marked.getMonth() + 1}月${marked.getDate()}日(${weekdayLabel(marked)}) 19:00`;

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-2 rounded-lg bg-surface p-4">
        <div className="flex items-center gap-2">
          <span className="text-caption text-fg2">〇〇 公式サイト</span>
        </div>
        <p className="text-body">
          次のライブは
          <span
            className="oshi-marker font-semibold"
            style={{ "--oshi": SAMPLE_COLOR } as React.CSSProperties}
          >
            {sample}
          </span>
          開演です。
        </p>
      </div>

      <div className="flex flex-col items-center gap-1 py-2">
        <span className="h-4 w-0.5 bg-separator" />
        <span className="text-caption font-semibold">日付を自動で読み取り</span>
        <svg aria-hidden width="14" height="16" viewBox="0 0 14 16" className="text-fg2">
          <path d="M7 1v13M2 9l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>

      <div className="rounded-lg bg-surface px-3 pt-3 pb-4">
        <div className="px-1 pb-2 text-caption font-semibold">{marked.getMonth() + 1}月</div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {week.map((date) => (
            <span key={`w${date.getDay()}`} className="text-caption text-fg2">
              {weekdayLabel(date)}
            </span>
          ))}
          {week.map((date) =>
            date.getTime() === marked.getTime() ? (
              <span key={date.toDateString()} className="flex flex-col items-center gap-[3px]">
                <span
                  className="oshi-ring flex size-[30px] items-center justify-center rounded-full text-body font-semibold"
                  style={{ "--oshi": SAMPLE_COLOR } as React.CSSProperties}
                >
                  {date.getDate()}
                </span>
                <span className="size-1.5 rounded-full" style={{ background: SAMPLE_COLOR }} />
              </span>
            ) : (
              <span key={date.toDateString()} className="py-1.5 text-body">
                {date.getDate()}
              </span>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
