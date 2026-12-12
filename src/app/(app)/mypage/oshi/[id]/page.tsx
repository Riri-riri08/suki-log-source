import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { SetupNotice } from "@/components/setup-notice";
import { OshiSettings } from "@/components/oshi-settings";
import { pickAvatars } from "@/lib/avatar";

export default async function OshiSettingsPage({ params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const { id } = await params;
  const supabase = await createClient();
  const [{ data: tab }, { data: accounts }, { data: milestones }, { data: allTabs }] = await Promise.all([
    supabase
      .from("tabs")
      .select("id, name, color, kind, type, child_noun, fan_posts_enabled, fan_scope")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("official_accounts")
      .select("id, tab_id, platform, external_ref, display_name, avatar_url, status, relation, enabled")
      .eq("tab_id", id)
      .order("created_at", { ascending: true }),
    supabase.from("tab_milestones").select("id, name, month, day, source").eq("tab_id", id),
    supabase.from("tabs").select("id, name, color, parent_id"),
  ]);
  if (!tab) notFound();

  return (
    <OshiSettings
      tab={tab}
      accounts={accounts ?? []}
      avatarUrl={pickAvatars(accounts ?? []).get(id) ?? null}
      milestones={milestones ?? []}
      childTabs={(allTabs ?? []).filter((t) => t.parent_id === id)}
      otherTabs={(allTabs ?? []).filter((t) => t.id !== id)}
    />
  );
}
