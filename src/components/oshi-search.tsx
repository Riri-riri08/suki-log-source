"use client";

import { useEffect, useState } from "react";
import { searchOshiCandidates, type OshiCandidate } from "@/app/oshi-actions";
import { OshiAvatarFace } from "@/components/oshi-avatar";

const SEARCH_DELAY_MS = 600;
const MIN_QUERY = 2;

// 打ち間違い（htps:// など）は、その場で直し方を出す
const BAD_SCHEME = /^h\w*:\/\//i;
const GOOD_SCHEME = /^https?:\/\//i;
const LOOKS_LIKE_URL = /^https?:\/\/\S+\.\S+/i;

export const PILL =
  "flex min-h-11 min-w-18 shrink-0 items-center justify-center rounded-full px-4 text-subhead font-semibold transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55";
export const PRIMARY =
  "flex min-h-12 w-full items-center justify-center rounded-full bg-brand px-6 py-2 text-center text-body font-semibold text-on-brand transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55 disabled:opacity-40";

export type AddInput = { entityId: string } | { url: string };

/** 名前なら打つ手が止まってから1回だけ候補を探す。URLなら探さずにそのまま使う */
export function useOshiSearch() {
  const [query, setQuery] = useState("");
  // どの入力に対する結果かを持っておき、入力が変わったら古い結果は出さない
  const [result, setResult] = useState<{ q: string; items: OshiCandidate[]; failed: boolean } | null>(null);

  const q = query.trim();
  const badScheme = BAD_SCHEME.test(q) && !GOOD_SCHEME.test(q);
  const isUrl = LOOKS_LIKE_URL.test(q);
  const isName = q.length >= MIN_QUERY && !BAD_SCHEME.test(q) && !isUrl;
  const candidates = isName && result?.q === q ? result.items : null;
  const failed = candidates !== null && result!.failed;

  useEffect(() => {
    if (!isName) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const items = await searchOshiCandidates(q);
        if (!cancelled) setResult({ q, items, failed: false });
      } catch {
        if (!cancelled) setResult({ q, items: [], failed: true });
      }
    }, SEARCH_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, isName]);

  return { query, setQuery, q, badScheme, isUrl, isName, candidates, failed };
}

/** 検索欄から候補の一覧まで。推しの追加と、集める場所の追加で同じものを使う */
export function OshiSearchPanel({
  search,
  label,
  help,
  error,
  busyId,
  onAdd,
}: {
  search: ReturnType<typeof useOshiSearch>;
  label: string;
  help: string;
  error: string | null;
  /** 追加している最中の行。ほかの行は押せなくする */
  busyId: string | null;
  onAdd: (input: AddInput, id: string) => void;
}) {
  const { query, setQuery, q, badScheme, isUrl, isName, candidates, failed } = search;

  return (
    <div className="flex flex-col pt-4 pb-[calc(var(--safe-bottom)+16px)]">
      <div className="px-4">
        <label htmlFor="oshi-q" className="block pb-2 text-caption text-fg2">
          {label}
        </label>
        <div className="relative">
          <svg aria-hidden width="18" height="18" viewBox="0 0 18 18" className="absolute top-[15px] left-3 text-fg2">
            <circle cx="7.5" cy="7.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M11.5 11.5L16 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            id="oshi-q"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="名前またはURL（例：星野ルカ）"
            aria-invalid={badScheme}
            aria-describedby="oshi-q-help"
            className={
              "min-h-12 w-full rounded-[12px] bg-surface py-2 pr-12 pl-10 text-body text-foreground outline-none placeholder:text-fg2 focus:shadow-[inset_0_0_0_2px_var(--c-text)] [&::-webkit-search-cancel-button]:hidden " +
              (badScheme ? "shadow-[inset_0_0_0_2px_var(--c-text)]" : "")
            }
          />
          {query && (
            <button
              type="button"
              aria-label="入力を消す"
              onClick={() => setQuery("")}
              className="absolute top-0.5 right-0.5 flex size-11 items-center justify-center text-fg2"
            >
              <svg aria-hidden width="18" height="18" viewBox="0 0 18 18">
                <circle cx="9" cy="9" r="9" fill="currentColor" />
                <path d="M6 6l6 6M12 6l-6 6" stroke="var(--c-bg-elevated)" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>

        {badScheme ? (
          <>
            <div id="oshi-q-help" role="alert" className="flex items-start gap-2 pt-2">
              <svg aria-hidden width="18" height="18" viewBox="0 0 18 18" className="mt-0.5 shrink-0">
                <path d="M9 1.5L17 16H1z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M9 7v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="9" cy="13.3" r="1" fill="currentColor" />
              </svg>
              <span className="text-subhead">
                URLの始まりが「{q.match(BAD_SCHEME)?.[0]}」になっています。「https://」に直すと追加できます。
              </span>
            </div>
            <div className="pt-2">
              <button
                type="button"
                className={PILL + " bg-brand text-on-brand"}
                onClick={() => setQuery(q.replace(BAD_SCHEME, "https://"))}
              >
                https:// に直す
              </button>
            </div>
          </>
        ) : (
          <p id="oshi-q-help" className="pt-2 text-caption text-fg2">
            {help}
          </p>
        )}
        {error && (
          <p role="alert" className="pt-2 text-subhead">
            {error}
          </p>
        )}
      </div>

      {isUrl && (
        <>
          <h2 className="px-4 pt-6 pb-2 text-caption font-semibold text-fg2">このURLから追加</h2>
          <div className="ml-4 flex min-h-14 items-center gap-4 py-2 pr-4">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-body font-semibold">ページを読み取って追加</span>
              <span className="text-subhead [overflow-wrap:anywhere] text-fg2">{q}</span>
            </span>
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() => onAdd({ url: q }, "url")}
              className={PILL + " bg-brand text-on-brand disabled:opacity-40"}
            >
              {busyId === "url" ? "追加中…" : "追加"}
            </button>
          </div>
        </>
      )}

      {isName && candidates === null && (
        <p className="px-4 pt-6 text-subhead text-fg2" role="status">
          探しています…
        </p>
      )}

      {candidates !== null && (
        <>
          {candidates.length > 0 && (
            <h2 className="px-4 pt-6 pb-2 text-caption font-semibold text-fg2">見つかった候補 {candidates.length}件</h2>
          )}
          {candidates.map((c) => (
            <div key={c.entityId} className="ml-4 flex min-h-14 items-center gap-4 border-b border-separator py-2 pr-4">
              <span
                aria-hidden
                className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface text-subhead font-semibold"
              >
                <OshiAvatarFace avatarUrl={c.avatarUrl} initial={[...c.name][0]} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-body font-semibold">{c.name}</span>
                <span className="text-caption text-fg2">{c.detail}</span>
              </span>
              {c.addable ? (
                <button
                  type="button"
                  aria-label={`${c.name}を追加`}
                  disabled={busyId !== null}
                  onClick={() => onAdd({ entityId: c.entityId }, c.entityId)}
                  className={PILL + " bg-brand text-on-brand disabled:opacity-40"}
                >
                  {busyId === c.entityId ? "追加中…" : "追加"}
                </button>
              ) : (
                <button type="button" disabled aria-disabled className={PILL + " cursor-not-allowed bg-surface text-fg2"}>
                  追加できません
                </button>
              )}
            </div>
          ))}
          <p className="px-4 pt-2 text-caption text-fg2" role={failed ? "alert" : undefined}>
            {failed ? "いま探せませんでした。通信を確かめるか、" : candidates.length === 0 ? "見つかりませんでした。" : "候補にないときは、"}
            YouTube・X・公式サイトのURLを貼り付けてください。
          </p>
        </>
      )}
    </div>
  );
}
