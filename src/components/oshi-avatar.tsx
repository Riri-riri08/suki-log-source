"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** 推しの丸の中身。アイコン画像があれば画像、読み込めなければ1文字に戻す */
export function OshiAvatarFace({
  avatarUrl,
  initial,
  className,
}: {
  avatarUrl: string | null;
  initial: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (avatarUrl && !failed) {
    return (
      // 外部のプロフィール画像。next/image にすると配信元ごとに許可の設定が要る
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={cn("size-full rounded-full bg-surface-alt object-cover", className)}
      />
    );
  }
  return <>{initial}</>;
}
