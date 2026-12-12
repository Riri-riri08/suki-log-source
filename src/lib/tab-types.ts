import type { TabKind, TabType } from "@/lib/supabase/types";

// 「グループ／メンバー」はアイドル向けの言い方なので、内部では まとめ／単体 として扱う。
// 種類は画面に出す言葉を変えるだけで、構造そのものは変わらない。
// 人物・クリエイターは単体、それ以外は子タブを持てるまとめになる
export const TAB_TYPES: TabType[] = ["人物", "グループ", "作品", "ゲーム", "チーム", "クリエイター"];

export const TAB_TYPE_KIND: Record<TabType, TabKind> = {
  人物: "single",
  グループ: "collection",
  作品: "collection",
  ゲーム: "collection",
  チーム: "collection",
  クリエイター: "single",
};

export const TAB_TYPE_CHILD_NOUN: Partial<Record<TabType, string>> = {
  グループ: "メンバー",
  作品: "キャラクター・声優・監督",
  ゲーム: "運営告知・アップデート",
  チーム: "選手・監督",
};
