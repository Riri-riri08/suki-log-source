"use client";

import { useEffect, useState } from "react";

/** カウントダウンを進めるための現在時刻。
 * 最初はサーバーが描いた時刻をそのまま使う（ズレると画面がちらつくため）。
 * 画面が開いている間だけ1分おきに進める */
export function useNow(initial: Date): Date {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
