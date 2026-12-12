"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { nextTabColor } from "@/lib/palette";
import { TAB_TYPE_KIND, TAB_TYPE_CHILD_NOUN } from "@/lib/tab-types";
import { ingestDueAccounts, ingestFanPosts } from "@/lib/ingest/run";
import {
  searchWikidataMilestoneCandidates,
  searchWikidataAffiliationCandidates,
} from "@/lib/wikidata";
import type { PlatformKind, TabType } from "@/lib/supabase/types";

/** タブと公式アカウントはフィード・カレンダー・マイページの3画面すべてに出るので、
 * どれか1つだけ再読み込みすると、他の画面には消したはずのタブが残って見える。
 * 実際「カレンダーからタブを削除しても消えない」という不具合になっていた */
function revalidateTabViews() {
  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/mypage");
}

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("not authenticated");
  return { supabase, user };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

export async function renameTab(tabId: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("名前を入力してください");

  const { supabase } = await requireUser();
  const { error } = await supabase.from("tabs").update({ name: trimmed }).eq("id", tabId);
  if (error) throw new Error(error.message);

  revalidateTabViews();
}

export async function updateTabType(tabId: string, type: TabType) {
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("tabs")
    .update({
      type,
      kind: TAB_TYPE_KIND[type],
      child_noun: TAB_TYPE_CHILD_NOUN[type] ?? null,
    })
    .eq("id", tabId);
  if (error) throw new Error(error.message);

  revalidateTabViews();
}

export async function updateTabColor(tabId: string, color: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("tabs").update({ color }).eq("id", tabId);
  if (error) throw new Error(error.message);

  revalidateTabViews();
}

export async function updateTabFanScope(tabId: string, scope: "collection" | "self") {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("tabs").update({ fan_scope: scope }).eq("id", tabId);
  if (error) throw new Error(error.message);

  revalidateTabViews();
}

export async function addChildTab(formData: FormData) {
  const parentId = String(formData.get("parentId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!parentId || !name) throw new Error("名前を入力してください");

  const { supabase, user } = await requireUser();
  const { data: existingTabs } = await supabase.from("tabs").select("color");
  const color = nextTabColor((existingTabs ?? []).map((t) => t.color));

  const { error } = await supabase.from("tabs").insert({
    user_id: user.id,
    name,
    color,
    kind: "single",
    parent_id: parentId,
  });
  if (error) throw new Error(error.message);

  revalidateTabViews();
}

export async function reorderTabs(orderedTabIds: string[]) {
  const { supabase } = await requireUser();
  await Promise.all(
    orderedTabIds.map((id, index) =>
      supabase.from("tabs").update({ sort_order: index }).eq("id", id),
    ),
  );

  revalidateTabViews();
}

export async function detachChildTab(tabId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("tabs").update({ parent_id: null }).eq("id", tabId);
  if (error) throw new Error(error.message);

  revalidateTabViews();
}

export async function deleteTab(tabId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("tabs").delete().eq("id", tabId);
  if (error) throw new Error(error.message);

  revalidateTabViews();
}

const UNSUPPORTED_PLATFORMS: PlatformKind[] = ["instagram", "tiktok"];

export async function addOfficialAccount(formData: FormData) {
  const tabId = String(formData.get("tabId") ?? "");
  const platform = String(formData.get("platform") ?? "") as PlatformKind;
  const externalRef = String(formData.get("externalRef") ?? "").trim();
  const relation = formData.get("relation") === "affiliation" ? "affiliation" : "self";
  if (!tabId || !platform || !externalRef) throw new Error("アカウントを入力してください");

  const { supabase } = await requireUser();
  const { error } = await supabase.from("official_accounts").insert({
    tab_id: tabId,
    platform,
    external_ref: externalRef,
    relation,
    status: UNSUPPORTED_PLATFORMS.includes(platform) ? "unsupported" : "active",
  });
  if (error) throw new Error(error.message);

  // 追加したのに何も表示されないと不安なので、その場で取得する
  if (!UNSUPPORTED_PLATFORMS.includes(platform)) {
    await ingestDueAccounts(tabId);
  }

  revalidateTabViews();
}

export async function removeOfficialAccount(accountId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("official_accounts").delete().eq("id", accountId);
  if (error) throw new Error(error.message);

  revalidateTabViews();
}

export async function addMilestone(formData: FormData) {
  const tabId = String(formData.get("tabId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const date = String(formData.get("date") ?? ""); // "YYYY-MM-DD" from <input type="date">
  const source = formData.get("source") === "wikidata" ? "wikidata" : "manual";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!tabId || !name || !match) throw new Error("記念日の名前と日付を入力してください");

  const { supabase } = await requireUser();
  const { error } = await supabase.from("tab_milestones").insert({
    tab_id: tabId,
    name,
    month: Number(match[2]),
    day: Number(match[3]),
    source,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/");
  revalidatePath("/calendar");
}

export async function searchMilestoneCandidates(query: string) {
  return searchWikidataMilestoneCandidates(query);
}

export async function searchAffiliationCandidates(query: string) {
  return searchWikidataAffiliationCandidates(query);
}

export async function removeMilestone(milestoneId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("tab_milestones").delete().eq("id", milestoneId);
  if (error) throw new Error(error.message);

  revalidatePath("/");
  revalidatePath("/calendar");
}

export async function removeTabEvent(eventId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("tab_events").delete().eq("id", eventId);
  if (error) throw new Error(error.message);

  revalidatePath("/calendar");
}

export async function updateDisplayName(displayName: string) {
  const trimmed = displayName.trim();
  if (!trimmed) throw new Error("表示名を入力してください");

  const { supabase } = await requireUser();
  const { error } = await supabase.auth.updateUser({ data: { display_name: trimmed } });
  if (error) throw new Error(error.message);

  revalidatePath("/mypage");
}

export async function toggleSavedPost(postId: string, saved: boolean) {
  const { supabase, user } = await requireUser();
  if (saved) {
    const { error } = await supabase
      .from("saved_posts")
      .upsert({ user_id: user.id, post_id: postId }, { onConflict: "user_id,post_id" });
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("saved_posts")
      .delete()
      .eq("user_id", user.id)
      .eq("post_id", postId);
    if (error) throw new Error(error.message);
  }

  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/mypage");
}

export async function exportAccountData() {
  const { supabase, user } = await requireUser();

  const [{ data: tabs }, { data: accounts }, { data: milestones }, { data: posts }] =
    await Promise.all([
      supabase.from("tabs").select("*"),
      supabase.from("official_accounts").select("*"),
      supabase.from("tab_milestones").select("*"),
      supabase.from("posts").select("*"),
    ]);

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      account: { email: user.email },
      tabs: tabs ?? [],
      officialAccounts: accounts ?? [],
      milestones: milestones ?? [],
      posts: posts ?? [],
    },
    null,
    2,
  );
}

export async function refreshTab(tabId: string) {
  const { supabase } = await requireUser();
  const { data: tab } = await supabase.from("tabs").select("id").eq("id", tabId).maybeSingle();
  if (!tab) throw new Error("tab not found");

  await ingestDueAccounts(tabId);
  await ingestFanPosts(tabId);

  revalidateTabViews();
}

/** ホームの「更新」。推しを1つずつではなく、全部まとめて取りに行く */
export async function refreshAll() {
  const { supabase } = await requireUser();
  const { data: tabs } = await supabase.from("tabs").select("id");

  for (const tab of tabs ?? []) {
    await ingestDueAccounts(tab.id);
    await ingestFanPosts(tab.id);
  }

  revalidateTabViews();
}
