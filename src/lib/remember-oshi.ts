"use client";

/** 絞り込みをURLに書き戻す。画面は作り直さず、住所だけ差し替える。
 * 下のタブはこれを読んで、画面を移っても同じ推しのままにする */
export function rememberOshi(oshiId: string | null): void {
  const url = oshiId
    ? `${window.location.pathname}?oshi=${oshiId}`
    : window.location.pathname;
  window.history.replaceState(null, "", url);
}
