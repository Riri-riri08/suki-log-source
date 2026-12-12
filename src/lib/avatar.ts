import type { AccountRelation, PlatformKind } from "@/lib/supabase/types";

/** 推しごとのアイコン画像。YouTube を優先し、無ければ X。
 * 所属先（事務所など）のアイコンは本人ではないので使わない */
export function pickAvatars(
  accounts: { tab_id: string; platform: PlatformKind; relation: AccountRelation; avatar_url: string | null }[],
): Map<string, string> {
  const byTab = new Map<string, string>();
  for (const platform of ["youtube", "x"] as const) {
    for (const a of accounts) {
      if (a.platform === platform && a.relation !== "affiliation" && a.avatar_url && !byTab.has(a.tab_id)) {
        byTab.set(a.tab_id, a.avatar_url);
      }
    }
  }
  return byTab;
}
