"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { OshiMark } from "@/components/oshi-mark";
import { OshiAvatarFace } from "@/components/oshi-avatar";
import { initial } from "@/lib/events";
import { OshiSourceSheet } from "@/components/oshi-source-sheet";
import { MilestoneSheet } from "@/components/milestone-sheet";
import { OshiAdvancedSheet, type AdvancedTab } from "@/components/oshi-advanced-sheet";
import { Chevron, ListHeading, PlusRow, PRESSABLE, ROW, SwitchVisual } from "@/components/ui/list-row";
import { deleteTab, removeMilestone, removeOfficialAccount, renameTab, updateTabColor } from "@/app/actions";
import { setOshiSourceEnabled } from "@/app/oshi-actions";
import { OSHI_SWATCHES, colorName } from "@/lib/palette";
import { PLATFORM_CODE, PLATFORM_LABELS, PLATFORM_SUPPORTED } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import type { AccountRelation, AccountStatus, MilestoneSource, PlatformKind } from "@/lib/supabase/types";

interface Account {
  id: string;
  platform: PlatformKind;
  external_ref: string;
  display_name: string | null;
  avatar_url: string | null;
  status: AccountStatus;
  relation: AccountRelation;
  enabled: boolean;
}

interface Milestone {
  id: string;
  name: string;
  month: number;
  day: number;
  source: MilestoneSource;
}

interface TabRef {
  id: string;
  name: string;
  color: string;
}

function BackIcon() {
  return (
    <svg aria-hidden width="10" height="18" viewBox="0 0 10 18" className="shrink-0">
      <path d="M8.5 1.5L1.5 9l7 7.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function sourceName(account: Account): string {
  if (account.display_name) return account.display_name;
  if (account.platform === "website") return account.external_ref.replace(/^https?:\/\/(www\.)?/, "");
  if (account.platform === "youtube" && account.external_ref.startsWith("UC")) return "チャンネル";
  return "@" + account.external_ref.replace(/^@/, "");
}

export function OshiSettings({
  tab,
  accounts,
  avatarUrl,
  milestones,
  childTabs,
  otherTabs,
}: {
  tab: AdvancedTab;
  accounts: Account[];
  avatarUrl: string | null;
  milestones: Milestone[];
  childTabs: TabRef[];
  otherTabs: TabRef[];
}) {
  const router = useRouter();
  const [name, setName] = useState(tab.name);
  const [color, setColor] = useState(tab.color);
  const [saved, setSaved] = useState(false);
  const [editingSources, setEditingSources] = useState(false);
  // 押した瞬間に切り替わって見えるよう、サーバーの返事を待たずに手元で持つ
  const [enabled, setEnabled] = useState(() => new Map(accounts.map((a) => [a.id, a.enabled])));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(task: () => Promise<void>) {
    setError(null);
    startTransition(async () => {
      try {
        await task();
      } catch (err) {
        setError(err instanceof Error ? err.message : "うまくいきませんでした。もう一度お試しください");
      }
    });
  }

  function saveName() {
    const next = name.trim();
    if (!next || next === tab.name) return;
    run(async () => {
      await renameTab(tab.id, next);
      setSaved(true);
      router.refresh();
    });
  }

  function pickColor(next: string) {
    setColor(next);
    run(() => updateTabColor(tab.id, next));
  }

  function toggleSource(account: Account) {
    const next = !enabled.get(account.id);
    setEnabled(new Map(enabled).set(account.id, next));
    run(() => setOshiSourceEnabled(account.id, next));
  }

  const current = colorName(color);
  const sameColor = otherTabs.find((t) => t.color.toLowerCase() === color.toLowerCase());
  const displayName = name.trim() || tab.name;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      {/* 文字を大きくしている人には、戻るボタンと名前を2段に分ける（1段だと「マイページ」が途中で折れる） */}
      <div className="@container border-b border-separator">
        <div className="grid min-h-11 grid-cols-[minmax(max-content,1fr)_auto_1fr] items-center gap-2 px-2 @max-[21rem]:flex @max-[21rem]:flex-col @max-[21rem]:items-start @max-[21rem]:gap-0 @max-[21rem]:pb-2">
          <Link
            href="/mypage"
            className="flex min-h-11 items-center gap-2 justify-self-start px-2 text-body transition-opacity duration-(--motion-fast) active:opacity-55"
          >
            <BackIcon />
            マイページ
          </Link>
          <h1 className="flex min-w-0 items-center gap-2 px-2 text-body font-semibold">
            <OshiMark color={color} avatarUrl={avatarUrl} initial={initial(displayName)} />
            <span className="[overflow-wrap:anywhere]">{displayName}</span>
          </h1>
          <span className="@max-[21rem]:hidden" />
        </div>
      </div>

      {error && (
        <p role="alert" className="px-4 pt-4 text-subhead">
          {error}
        </p>
      )}

      <ListHeading>名前</ListHeading>
      <form
        className="px-4"
        onSubmit={(e) => {
          e.preventDefault();
          saveName();
        }}
      >
        <label htmlFor="oshi-name" className="block pb-2 text-caption text-fg2">
          画面に表示する名前
        </label>
        <input
          id="oshi-name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setSaved(false);
          }}
          onBlur={saveName}
          enterKeyHint="done"
          className="min-h-12 w-full rounded-[12px] bg-surface px-4 py-2 text-body text-foreground outline-none focus:shadow-[inset_0_0_0_2px_var(--c-text)]"
        />
        <p role="status" className="min-h-6 pt-1 text-caption text-fg2">
          {saved ? "保存しました" : ""}
        </p>
      </form>

      <ListHeading className="pt-2">色</ListHeading>
      <div role="radiogroup" aria-label="推しの色" className="grid grid-cols-[repeat(7,44px)] px-4">
        {OSHI_SWATCHES.map((s) => {
          const on = s.hex.toLowerCase() === color.toLowerCase();
          return (
            <button
              key={s.hex}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={s.name}
              disabled={pending}
              onClick={() => pickColor(s.hex)}
              className="flex size-11 items-center justify-center"
            >
              <span
                className="flex size-8 items-center justify-center rounded-full"
                style={{
                  backgroundColor: s.hex,
                  boxShadow: on
                    ? "0 0 0 2px var(--c-bg), 0 0 0 4px var(--c-text)"
                    : "inset 0 0 0 1px var(--c-dot-outline)",
                }}
              >
                {on && (
                  <svg aria-hidden width="16" height="16" viewBox="0 0 20 20">
                    <circle cx="10" cy="10" r="10" fill="#FFFFFF" />
                    <path d="M5.5 10.5l3 3 6-7" fill="none" stroke="#16181D" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <p className="px-4 pt-2 text-caption text-fg2">
        いまの色：{current ?? "前に選んだ色（上から選び直せます）"}
        {sameColor && `（${sameColor.name}と同じ色です。見分けやすくするなら別の色を）`}
      </p>

      <ListHeading
        action={
          accounts.length > 0 && (
            <button
              type="button"
              onClick={() => setEditingSources((v) => !v)}
              className="-my-2 flex min-h-11 min-w-11 items-center justify-end text-subhead font-semibold"
            >
              {editingSources ? "完了" : "編集"}
            </button>
          )
        }
      >
        予定を集めている場所
      </ListHeading>
      {accounts.length === 0 && (
        <p className="px-4 pb-2 text-subhead text-fg2">まだありません。下から公式アカウントやURLを足してください。</p>
      )}
      {accounts.map((account) => {
        const supported = account.status === "active" && PLATFORM_SUPPORTED[account.platform];
        const on = supported && (enabled.get(account.id) ?? true);
        const label = PLATFORM_LABELS[account.platform] + (account.relation === "affiliation" ? "・所属先" : "");
        const body = (
          <>
            {/* そのアカウント自身のアイコン。まだ読み込んでいなければサービスの略号 */}
            <span
              aria-hidden
              className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface text-mini font-semibold"
            >
              <OshiAvatarFace avatarUrl={account.avatar_url} initial={PLATFORM_CODE[account.platform]} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={cn("text-body", !supported && "text-fg2")}>{label}</span>
              <span className="text-caption [overflow-wrap:anywhere] text-fg2">
                {supported ? sourceName(account) : "対応の準備中のため、まだ選べません"}
              </span>
            </span>
          </>
        );
        if (editingSources) {
          return (
            <div key={account.id} className={ROW}>
              {body}
              <button
                type="button"
                disabled={pending}
                aria-label={`${label}（${sourceName(account)}）を外す`}
                onClick={() => run(async () => {
                  await removeOfficialAccount(account.id);
                  router.refresh();
                })}
                className="-my-2 flex min-h-11 items-center px-2 text-subhead font-semibold"
              >
                外す
              </button>
            </div>
          );
        }
        return supported ? (
          <button
            key={account.id}
            type="button"
            role="switch"
            aria-checked={on}
            onClick={() => toggleSource(account)}
            className={cn(ROW, PRESSABLE)}
          >
            {body}
            <SwitchVisual on={on} />
          </button>
        ) : (
          <div key={account.id} className={ROW} aria-disabled>
            {body}
            <SwitchVisual on={false} disabled />
          </div>
        );
      })}
      <OshiSourceSheet tabId={tab.id} trigger={<PlusRow label="URLで場所を追加" />} />

      <ListHeading>記念日</ListHeading>
      {milestones.map((m) => (
        <div key={m.id} className={ROW}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-body">{m.name}</span>
            {m.source === "wikidata" && <span className="text-caption text-fg2">自動で追加</span>}
          </span>
          <span className="text-subhead text-fg2">
            {m.month}月{m.day}日
          </span>
          <button
            type="button"
            disabled={pending}
            aria-label={`${m.name}を消す`}
            onClick={() => run(async () => {
              await removeMilestone(m.id);
              router.refresh();
            })}
            className="-my-2 flex min-h-11 items-center px-2 text-subhead font-semibold"
          >
            消す
          </button>
        </div>
      ))}
      <MilestoneSheet tabId={tab.id} tabName={tab.name} trigger={<PlusRow label="記念日を追加" />} />

      <ListHeading>そのほか</ListHeading>
      <OshiAdvancedSheet
        tab={tab}
        childTabs={childTabs}
        trigger={
          <button type="button" className={cn(ROW, PRESSABLE)}>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-body">細かい設定</span>
              <span className="text-caption text-fg2">
                種類・ファンの投稿{tab.kind === "collection" ? `・${tab.child_noun ?? "メンバー"}` : "・所属先"}
              </span>
            </span>
            <Chevron />
          </button>
        }
      />

      <div className="flex flex-col items-center gap-2 px-4 pt-8">
        <RemoveOshi
          name={tab.name}
          onConfirm={async () => {
            await deleteTab(tab.id);
            router.replace("/mypage");
            router.refresh();
          }}
        />
        <span className="text-center text-caption text-fg2">集めた予定もいっしょに消えます。外す前に確認が出ます。</span>
      </div>
      <div className="h-8" />
    </div>
  );
}

/** アラートを出すのはここだけ。取り消せない操作なので */
function RemoveOshi({ name, onConfirm }: { name: string; onConfirm: () => Promise<void> }) {
  const [pending, startTransition] = useTransition();
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger className="flex min-h-12 w-full items-center justify-center rounded-full px-6 text-body shadow-[inset_0_0_0_1px_var(--c-separator)] transition-opacity duration-(--motion-fast) active:opacity-55">
        この推しを外す
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-scrim duration-(--motion-base) ease-(--ease-out) data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <AlertDialog.Popup className="sheet fixed top-1/2 left-1/2 z-50 flex w-[min(300px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-lg bg-elevated text-center text-foreground outline-none duration-(--motion-base) ease-(--ease-out) data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0">
          <div className="flex flex-col gap-1 px-4 pt-6 pb-4">
            <AlertDialog.Title className="text-body font-semibold">{name}を外しますか？</AlertDialog.Title>
            <AlertDialog.Description className="text-subhead">
              集めた予定もいっしょに消えます。元に戻せません。
            </AlertDialog.Description>
          </div>
          <div className="grid grid-cols-2 border-t border-separator">
            <AlertDialog.Close className="min-h-12 border-r border-separator text-body transition-opacity duration-(--motion-fast) active:opacity-55">
              キャンセル
            </AlertDialog.Close>
            <button
              type="button"
              disabled={pending}
              onClick={() => startTransition(onConfirm)}
              className="min-h-12 text-body font-semibold text-destructive transition-opacity duration-(--motion-fast) active:opacity-55"
            >
              {pending ? "外しています…" : "外す"}
            </button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
