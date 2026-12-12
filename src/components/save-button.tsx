"use client";

import { useState, useTransition } from "react";
import { StarIcon } from "lucide-react";
import { toggleSavedPost } from "@/app/actions";
import { cn } from "@/lib/utils";

export function SaveButton({
  postId,
  initialSaved,
}: {
  postId: string;
  initialSaved: boolean;
}) {
  const [saved, setSaved] = useState(initialSaved);
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      aria-label={saved ? "保存を解除" : "保存する"}
      disabled={pending}
      onClick={() => {
        const next = !saved;
        setSaved(next);
        startTransition(() => toggleSavedPost(postId, next));
      }}
      // 星は小さいので、見た目はそのまま押せる範囲だけ広げる
      className="-m-3 flex size-11 shrink-0 items-center justify-center"
    >
      <StarIcon
        className={cn("size-4", saved ? "fill-foreground text-foreground" : "text-ink-3")}
      />
    </button>
  );
}
