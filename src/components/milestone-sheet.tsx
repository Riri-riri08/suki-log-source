"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageSheet, PageSheetContent, PageSheetTrigger, SheetTextButton } from "@/components/ui/page-sheet";
import { ListHeading, ROW } from "@/components/ui/list-row";
import { PILL, PRIMARY } from "@/components/oshi-search";
import { addMilestone, searchMilestoneCandidates } from "@/app/actions";
import type { MilestoneCandidate, MilestoneDate } from "@/lib/wikidata";

const FIELD =
  "min-h-12 w-full rounded-[12px] bg-surface px-4 py-2 text-body text-foreground outline-none placeholder:text-fg2 focus:shadow-[inset_0_0_0_2px_var(--c-text)]";

/** 記念日の追加。開いたらすぐ推しの名前で探し、見つからなければ手で入れる */
export function MilestoneSheet({ tabId, tabName, trigger }: { tabId: string; tabName: string; trigger: React.ReactElement }) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);

  return (
    <PageSheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setSession((s) => s + 1);
      }}
    >
      <PageSheetTrigger render={trigger} />
      {open && <MilestoneFlow key={session} tabId={tabId} tabName={tabName} onClose={() => setOpen(false)} />}
    </PageSheet>
  );
}

function monthDay(date: string): string {
  const [, m, d] = date.split("-");
  return `${Number(m)}月${Number(d)}日`;
}

function MilestoneFlow({ tabId, tabName, onClose }: { tabId: string; tabName: string; onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState(tabName);
  const [candidates, setCandidates] = useState<MilestoneCandidate[] | null>(null);
  const [searching, startSearch] = useTransition();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function search(q: string) {
    startSearch(async () => {
      try {
        setCandidates(await searchMilestoneCandidates(q));
      } catch {
        setCandidates([]);
      }
    });
  }

  // 開いた時点で一度だけ、推しの名前で探しておく
  useEffect(() => {
    search(tabName);
  }, [tabName]);

  function save(fd: FormData) {
    setError(null);
    fd.set("tabId", tabId);
    startTransition(async () => {
      try {
        await addMilestone(fd);
        onClose();
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "追加できませんでした。もう一度お試しください");
      }
    });
  }

  function addCandidate(c: MilestoneCandidate, d: MilestoneDate) {
    const fd = new FormData();
    fd.set("name", `${c.label} ${d.label}`);
    fd.set("date", d.date);
    fd.set("source", "wikidata");
    save(fd);
  }

  const dated = (candidates ?? []).flatMap((c) => c.dates.map((d) => ({ c, d })));

  return (
    <PageSheetContent title="記念日を追加" left={<SheetTextButton onClick={onClose}>キャンセル</SheetTextButton>}>
      <div className="flex flex-col pb-[calc(var(--safe-bottom)+16px)]">
        <form
          className="px-4 pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            search(query);
          }}
        >
          <label htmlFor="milestone-q" className="block pb-2 text-caption text-fg2">
            名前から探す
          </label>
          <input
            id="milestone-q"
            type="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={FIELD + " [&::-webkit-search-cancel-button]:hidden"}
          />
        </form>
        {error && (
          <p role="alert" className="px-4 pt-2 text-subhead">
            {error}
          </p>
        )}

        {searching ? (
          <p role="status" className="px-4 pt-6 text-subhead text-fg2">
            探しています…
          </p>
        ) : (
          candidates !== null && (
            <>
              <ListHeading>見つかった日付 {dated.length}件</ListHeading>
              {dated.map(({ c, d }) => (
                <div key={`${c.id}-${d.label}`} className={ROW}>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-body">
                      {c.label} {d.label}
                    </span>
                    <span className="text-caption text-fg2">{monthDay(d.date)}</span>
                  </span>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => addCandidate(c, d)}
                    className={PILL + " bg-brand text-on-brand disabled:opacity-40"}
                  >
                    追加
                  </button>
                </div>
              ))}
              {dated.length === 0 && (
                <p className="px-4 text-subhead text-fg2">見つかりませんでした。下で日付を入れて追加できます。</p>
              )}
            </>
          )
        )}

        <ListHeading>自分で入れる</ListHeading>
        <form action={save} className="flex flex-col gap-4 px-4">
          <div>
            <label htmlFor="milestone-name" className="block pb-2 text-caption text-fg2">
              名前
            </label>
            <input id="milestone-name" name="name" placeholder="例：結成記念日" className={FIELD} />
          </div>
          <div>
            <label htmlFor="milestone-date" className="block pb-2 text-caption text-fg2">
              日付
            </label>
            <input id="milestone-date" name="date" type="date" className={FIELD} />
          </div>
          <button type="submit" disabled={pending} className={PRIMARY}>
            {pending ? "追加しています…" : "追加"}
          </button>
        </form>
      </div>
    </PageSheetContent>
  );
}
