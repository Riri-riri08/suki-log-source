"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageSheet, PageSheetContent, PageSheetTrigger, SheetTextButton } from "@/components/ui/page-sheet";
import {
  addOshi,
  ingestOshiAccount,
  undoAddOshi,
  upcomingForOshi,
  type AddedOshi,
  type FoundEvent,
} from "@/app/oshi-actions";
import { OshiSearchPanel, PRIMARY, useOshiSearch, type AddInput } from "@/components/oshi-search";
import { parseDayKey } from "@/lib/calendar";
import { shortDate, timeLabel } from "@/lib/events";

/** 進み具合。シートを閉じても読み取りは続くので、コンポーネントの外に置く */
export async function readAll(accountIds: string[], onStep: (done: number) => void) {
  let done = 0;
  for (const id of accountIds) {
    try {
      await ingestOshiAccount(id);
    } catch {
      // 1か所読めなくても残りは続ける。3時間おきの自動更新でもう一度読みに行く
    }
    done += 1;
    onStep(done);
  }
}

/** どこから開いても同じ「推しを追加」シート。はじめの説明からは trigger なしで開いた状態で出す */
export function AddOshiButton({ trigger, defaultOpen = false }: { trigger?: React.ReactElement; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  // 開くたびに中身を作り直して、前回の入力や結果を残さない
  const [session, setSession] = useState(0);

  return (
    <PageSheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setSession((s) => s + 1);
      }}
    >
      {trigger && <PageSheetTrigger render={trigger} />}
      {open && <AddOshiFlow key={session} onClose={() => setOpen(false)} onAnother={() => setSession((s) => s + 1)} />}
    </PageSheet>
  );
}

function AddOshiFlow({ onClose, onAnother }: { onClose: () => void; onAnother: () => void }) {
  const router = useRouter();
  const search = useOshiSearch();
  const [error, setError] = useState<string | null>(null);
  const [adding, startAdding] = useTransition();
  const [addingId, setAddingId] = useState<string | null>(null);
  const [added, setAdded] = useState<AddedOshi | null>(null);
  const [readCount, setReadCount] = useState(0);
  const [found, setFound] = useState<FoundEvent[]>([]);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function add(input: AddInput, id: string) {
    setError(null);
    setAddingId(id);
    startAdding(async () => {
      try {
        const result = await addOshi(input);
        setAdded(result);
        const refreshFound = () =>
          upcomingForOshi(result.tabId)
            .then((events) => mounted.current && setFound(events))
            .catch(() => {});
        refreshFound();
        void readAll(result.accountIds, (done) => {
          if (mounted.current) setReadCount(done);
          refreshFound();
          router.refresh();
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "追加できませんでした。もう一度お試しください");
      } finally {
        setAddingId(null);
      }
    });
  }

  if (added) {
    const total = added.accountIds.length;
    const reading = readCount < total;
    return (
      <PageSheetContent
        title="推しを追加"
        left={
          <SheetTextButton
            onClick={async () => {
              onClose();
              await undoAddOshi(added.tabId);
              router.refresh();
            }}
          >
            取り消す
          </SheetTextButton>
        }
        footer={
          <div className="flex flex-col gap-2">
            <button
              type="button"
              className={PRIMARY}
              onClick={() => {
                onClose();
                router.push(`/?oshi=${added.tabId}`);
                router.refresh();
              }}
            >
              完了
            </button>
            {/* 推しが何人もいる人は、閉じて＋を押し直さずに続けて追加できる */}
            <button
              type="button"
              onClick={onAnother}
              className="flex min-h-11 items-center justify-center text-body transition-opacity duration-(--motion-fast) active:opacity-55"
            >
              続けてほかの推しを追加
            </button>
            {total === 0 && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  router.push(`/mypage/oshi/${added.tabId}`);
                }}
                className="flex min-h-11 items-center justify-center text-body transition-opacity duration-(--motion-fast) active:opacity-55"
              >
                集める場所を足す
              </button>
            )}
          </div>
        }
      >
        <div className="flex flex-col px-4 pt-6">
          <div className="flex flex-col items-center gap-2 text-center">
            <svg aria-hidden width="44" height="44" viewBox="0 0 56 56">
              <circle cx="28" cy="28" r="28" fill="var(--c-accent)" />
              <path d="M17 29l7.5 7.5L40 21" fill="none" stroke="var(--c-on-accent)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <p className="mt-2 text-heading font-semibold" role="status">
              {added.name}を追加しました
            </p>
            <p className="text-subhead text-fg2">
              {added.colorName ? `色は${added.colorName}にしました（あとで変えられます）` : "色はあとで変えられます"}
            </p>
          </div>

          {total > 0 ? (
            <div className="mt-6 flex flex-col gap-2">
              <div className="flex flex-wrap justify-between gap-2 text-caption text-fg2">
                <span className="font-semibold text-foreground">
                  {reading ? `投稿を読み取り中　${readCount}／${total}か所` : `${total}か所の読み取りが終わりました`}
                </span>
                {reading && <span>閉じても続きます</span>}
              </div>
              <div
                role="progressbar"
                aria-label="投稿の読み取り"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={readCount}
                className="h-1 overflow-hidden rounded-full bg-surface"
              >
                <div
                  className="h-full bg-brand transition-[width] duration-(--motion-base) ease-(--ease-out)"
                  style={{ width: `${(readCount / total) * 100}%` }}
                />
              </div>
            </div>
          ) : (
            <p className="mt-6 text-subhead text-fg2">
              予定を集める場所がまだありません。「集める場所を足す」から、YouTube・X・公式サイトのURLを足してください。
            </p>
          )}

          {total > 0 && (
            <>
              <h2 className="pt-6 pb-2 text-caption font-semibold text-fg2">これまでに見つかった予定 {found.length}件</h2>
              {found.map((e, i) => (
                <div key={i} className="flex min-h-14 items-center gap-4 border-b border-separator py-2">
                  <span className="w-20 shrink-0 text-subhead font-semibold">{shortDate(parseDayKey(e.date))}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-body">{e.name}</span>
                    <span className="text-caption text-fg2">
                      {timeLabel(e.time)}
                      {e.isDeadline && "・締切"}
                    </span>
                  </span>
                </div>
              ))}
              {found.length === 0 && !reading && (
                <p className="text-subhead text-fg2">
                  まだ見つかっていません。投稿に日付が出てきたら、自動でホームに入ります。
                </p>
              )}
            </>
          )}
          <div className="min-h-6" />
        </div>
      </PageSheetContent>
    );
  }

  return (
    <PageSheetContent title="推しを追加" left={<SheetTextButton onClick={onClose}>キャンセル</SheetTextButton>}>
      <OshiSearchPanel
        search={search}
        label="推しを探す"
        help="名前を入れると、YouTube・公式サイトの公式アカウントを自動で探します。"
        error={error}
        busyId={adding ? addingId : null}
        onAdd={add}
      />
    </PageSheetContent>
  );
}
