"use client";

import { useState, useTransition } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SettingsRow } from "@/components/settings-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exportAccountData, signOut, updateDisplayName } from "@/app/actions";

export function AccountDataSheet({
  email,
  currentName,
}: {
  email: string | null;
  currentName: string;
}) {
  const [name, setName] = useState(currentName);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSave() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      try {
        await updateDisplayName(name);
        setSaved(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    });
  }

  function handleExport() {
    startTransition(async () => {
      const json = await exportAccountData();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sukilog-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  return (
    <Sheet>
      <SettingsRow label="アカウント" sub={email ?? undefined} />
      <SheetContent>
        <SheetHeader>
          <SheetTitle>アカウント</SheetTitle>
        </SheetHeader>

        <div className="flex flex-col gap-2">
          <label htmlFor="display-name" className="text-caption text-ink-2">
            名前
          </label>
          <div className="flex gap-2">
            <Input
              id="display-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSaved(false);
              }}
            />
            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              disabled={pending || name.trim() === "" || name === currentName}
              onClick={handleSave}
            >
              {saved ? "保存した" : "保存"}
            </Button>
          </div>
          {error && <p className="text-caption text-destructive">{error}</p>}
          {email && <p className="pt-1 text-caption text-ink-3">ログイン中：{email}</p>}
        </div>

        <div className="flex flex-col gap-2">
          <Button type="button" variant="outline" disabled={pending} onClick={handleExport}>
            {pending ? "書き出し中…" : "データをダウンロード"}
          </Button>
          <form action={signOut}>
            <Button type="submit" variant="ghost" className="w-full text-destructive">
              ログアウト
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}
