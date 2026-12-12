"use client";

import { useEffect } from "react";

/** public/sw.js を登録する。中身は空だが、ブラウザによってはこれが無いと
 * 「ホーム画面に追加」が出ないため */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  return null;
}
