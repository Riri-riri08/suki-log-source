"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageSheet, PageSheetContent, PageSheetTrigger, SheetTextButton } from "@/components/ui/page-sheet";
import { ListHeading, PRESSABLE, ROW, SwitchVisual } from "@/components/ui/list-row";
import { OshiDot } from "@/components/oshi-mark";
import { PILL } from "@/components/oshi-search";
import {
  addChildTab,
  addOfficialAccount,
  detachChildTab,
  searchAffiliationCandidates,
  updateTabFanScope,
  updateTabType,
} from "@/app/actions";
import { setOshiFanPosts } from "@/app/oshi-actions";
import { TAB_TYPES } from "@/lib/tab-types";
import { cn } from "@/lib/utils";
import type { AffiliationCandidate } from "@/lib/wikidata";
import type { PlatformKind, TabFanScope, TabKind, TabType } from "@/lib/supabase/types";

export interface AdvancedTab {
  id: string;
  name: string;
  color: string;
  kind: TabKind;
  type: TabType;
  child_noun: string | null;
  fan_posts_enabled: boolean;
  fan_scope: TabFanScope;
}

const FIELD =
  "min-h-12 w-full min-w-0 rounded-[12px] bg-surface px-4 py-2 text-body text-foreground outline-none placeholder:text-fg2 focus:shadow-[inset_0_0_0_2px_var(--c-text)]";

function RadioMark({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-[22px] shrink-0 rounded-full",
        on ? "shadow-[inset_0_0_0_7px_var(--c-accent)]" : "shadow-[inset_0_0_0_2px_var(--c-separator)]",
      )}
    />
  );
}

/** ふだん触らない設定。開いた人が最初に見るのは名前・色・集める場所だけにしたいので、ここに分ける */
export function OshiAdvancedSheet({
  tab,
  childTabs,
  trigger,
}: {
  tab: AdvancedTab;
  childTabs: { id: string; name: string; color: string }[];
  trigger: React.ReactElement;
}) {
  const [open, setOpen] = useState(false);
  return (
    <PageSheet open={open} onOpenChange={setOpen}>
      <PageSheetTrigger render={trigger} />
      {open && <AdvancedBody tab={tab} childTabs={childTabs} onClose={() => setOpen(false)} />}
    </PageSheet>
  );
}

function AdvancedBody({
  tab,
  childTabs,
  onClose,
}: {
  tab: AdvancedTab;
  childTabs: { id: string; name: string; color: string }[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fanPosts, setFanPosts] = useState(tab.fan_posts_enabled);
  const [childName, setChildName] = useState("");
  const [affiliationQuery, setAffiliationQuery] = useState(tab.name);
  const [affiliations, setAffiliations] = useState<AffiliationCandidate[] | null>(null);
  const [searching, startSearch] = useTransition();
  const childNoun = tab.child_noun ?? "メンバー";

  function run(task: () => Promise<unknown>) {
    setError(null);
    startTransition(async () => {
      try {
        await task();
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "うまくいきませんでした。もう一度お試しください");
      }
    });
  }

  function addAffiliation(platform: PlatformKind, externalRef: string) {
    const fd = new FormData();
    fd.set("tabId", tab.id);
    fd.set("platform", platform);
    fd.set("externalRef", externalRef);
    fd.set("relation", "affiliation");
    run(() => addOfficialAccount(fd));
  }

  return (
    <PageSheetContent title="細かい設定" left={<SheetTextButton onClick={onClose}>閉じる</SheetTextButton>}>
      <div className="flex flex-col pb-[calc(var(--safe-bottom)+16px)]">
        {error && (
          <p role="alert" className="px-4 pt-4 text-subhead">
            {error}
          </p>
        )}

        <ListHeading>種類</ListHeading>
        <div role="radiogroup" aria-label="種類" className="flex flex-wrap gap-x-2 px-4">
          {TAB_TYPES.map((t) => {
            const on = tab.type === t;
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={pending}
                onClick={() => run(() => updateTabType(tab.id, t))}
                className="flex min-h-11 items-center"
              >
                <span
                  className={cn(
                    "flex min-h-8 items-center rounded-full px-4 text-subhead font-medium",
                    on ? "bg-brand text-on-brand" : "shadow-[inset_0_0_0_1px_var(--c-separator)]",
                  )}
                >
                  {t}
                </span>
              </button>
            );
          })}
        </div>
        <p className="px-4 pt-1 text-caption text-fg2">
          グループ・作品・ゲーム・チームにすると、{childNoun}を1人ずつ追加して別々に追えます。
        </p>

        <ListHeading>ファンの投稿</ListHeading>
        <button
          type="button"
          role="switch"
          aria-checked={fanPosts}
          disabled={pending}
          onClick={() => {
            const next = !fanPosts;
            setFanPosts(next);
            run(() => setOshiFanPosts(tab.id, next));
          }}
          className={cn(ROW, PRESSABLE)}
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-body">ファンの投稿も予定さがしに使う</span>
            {/* 「表示する」と誤解されやすいので、ここで打ち消しておく */}
            <span className="text-caption text-fg2">投稿は表示せず、日付だけ読み取ります</span>
          </span>
          <SwitchVisual on={fanPosts} />
        </button>

        {tab.kind === "collection" && fanPosts && (
          <>
            <ListHeading>ファンの投稿を拾う範囲</ListHeading>
            {(
              [
                { value: "collection", label: `${tab.type}全体`, sub: `${childNoun}のだれか1人でも話題になっていれば拾う` },
                { value: "self", label: `「${tab.name}」の話題だけ`, sub: null },
              ] satisfies { value: TabFanScope; label: string; sub: string | null }[]
            ).map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={tab.fan_scope === o.value}
                disabled={pending}
                onClick={() => run(() => updateTabFanScope(tab.id, o.value))}
                className={cn(ROW, PRESSABLE)}
              >
                <RadioMark on={tab.fan_scope === o.value} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-body">{o.label}</span>
                  {o.sub && <span className="text-caption text-fg2">{o.sub}</span>}
                </span>
              </button>
            ))}
          </>
        )}

        {tab.kind === "collection" && (
          <>
            <ListHeading>{childNoun}を別々に追う</ListHeading>
            {childTabs.length === 0 && (
              <p className="px-4 pb-2 text-caption text-fg2">
                追加すると、その{childNoun}だけの予定をホームで絞り込めます。
              </p>
            )}
            {childTabs.map((child) => (
              <div key={child.id} className={ROW}>
                <OshiDot color={child.color} size={12} />
                <span className="min-w-0 flex-1 text-body">{child.name}</span>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => detachChildTab(child.id))}
                  className="-my-2 flex min-h-11 items-center px-2 text-subhead font-semibold"
                >
                  外す
                </button>
              </div>
            ))}
            <form
              className="flex gap-2 px-4 pt-2"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData();
                fd.set("parentId", tab.id);
                fd.set("name", childName);
                run(async () => {
                  await addChildTab(fd);
                  setChildName("");
                });
              }}
            >
              <label htmlFor="child-name" className="sr-only">
                {childNoun}の名前
              </label>
              <input
                id="child-name"
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                placeholder={`${childNoun}の名前`}
                className={FIELD}
              />
              <button type="submit" disabled={pending || !childName.trim()} className={PILL + " bg-brand text-on-brand disabled:opacity-40"}>
                追加
              </button>
            </form>
          </>
        )}

        {tab.kind === "single" && (
          <>
            <ListHeading>所属先から探す</ListHeading>
            <p className="px-4 pb-2 text-caption text-fg2">
              事務所やグループの公式アカウントを追加すると、その中から「{tab.name}」が出てくる投稿だけを拾います。
            </p>
            <form
              className="flex gap-2 px-4"
              onSubmit={(e) => {
                e.preventDefault();
                startSearch(async () => {
                  try {
                    setAffiliations(await searchAffiliationCandidates(affiliationQuery));
                  } catch {
                    setAffiliations([]);
                  }
                });
              }}
            >
              <label htmlFor="affiliation-q" className="sr-only">
                人物・グループ名
              </label>
              <input
                id="affiliation-q"
                type="search"
                enterKeyHint="search"
                value={affiliationQuery}
                onChange={(e) => setAffiliationQuery(e.target.value)}
                placeholder="人物・グループ名"
                className={FIELD + " [&::-webkit-search-cancel-button]:hidden"}
              />
              <button type="submit" disabled={searching} className={PILL + " shadow-[inset_0_0_0_1px_var(--c-separator)]"}>
                {searching ? "探しています…" : "探す"}
              </button>
            </form>
            {affiliations !== null && affiliations.length === 0 && (
              <p className="px-4 pt-2 text-caption text-fg2">見つかりませんでした。「集める場所を追加」からURLで足せます。</p>
            )}
            {affiliations?.map((c) => (
              <div key={c.id} className={cn(ROW, "flex-col items-stretch gap-1")}>
                <span className="text-body">
                  {c.label}
                  {c.description && <span className="text-caption text-fg2">・{c.description}</span>}
                </span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["youtube", "YouTube", c.youtubeChannelId],
                      ["x", "X", c.xUsername],
                      ["website", "公式サイト", c.website],
                    ] as const
                  ).map(
                    ([platform, label, ref]) =>
                      ref && (
                        <button
                          key={platform}
                          type="button"
                          disabled={pending}
                          onClick={() => addAffiliation(platform, ref)}
                          className={PILL + " shadow-[inset_0_0_0_1px_var(--c-separator)]"}
                        >
                          ＋ {label}
                        </button>
                      ),
                  )}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </PageSheetContent>
  );
}
