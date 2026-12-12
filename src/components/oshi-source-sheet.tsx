"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageSheet, PageSheetContent, PageSheetTrigger, SheetTextButton } from "@/components/ui/page-sheet";
import { OshiSearchPanel, useOshiSearch, type AddInput } from "@/components/oshi-search";
import { readAll } from "@/components/add-oshi-sheet";
import { addOshiSources } from "@/app/oshi-actions";

/** 推しの設定の「＋ URLで場所を追加」。推しの追加と同じ検索欄で、名前からもURLからも足せる */
export function OshiSourceSheet({ tabId, trigger }: { tabId: string; trigger: React.ReactElement }) {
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
      {open && <SourceFlow key={session} tabId={tabId} onClose={() => setOpen(false)} />}
    </PageSheet>
  );
}

function SourceFlow({ tabId, onClose }: { tabId: string; onClose: () => void }) {
  const router = useRouter();
  const search = useOshiSearch();
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function add(input: AddInput, id: string) {
    setError(null);
    setBusyId(id);
    startTransition(async () => {
      try {
        const ids = await addOshiSources(tabId, input);
        onClose();
        router.refresh();
        // 読み取りはシートを閉じたあとも続け、終わるたびに画面を新しくする
        void readAll(ids, () => router.refresh());
      } catch (err) {
        setError(err instanceof Error ? err.message : "追加できませんでした。もう一度お試しください");
      } finally {
        setBusyId(null);
      }
    });
  }

  return (
    <PageSheetContent title="集める場所を追加" left={<SheetTextButton onClick={onClose}>キャンセル</SheetTextButton>}>
      <OshiSearchPanel
        search={search}
        label="公式アカウントを探す"
        help="名前を入れると公式アカウントを探します。YouTube・X・公式サイトのURLを貼っても追加できます。"
        error={error}
        busyId={busyId}
        onAdd={add}
      />
    </PageSheetContent>
  );
}
