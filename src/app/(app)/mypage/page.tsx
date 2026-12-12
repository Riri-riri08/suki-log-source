import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { SetupNotice } from "@/components/setup-notice";
import { MyOshiList } from "@/components/my-oshi-list";
import { AccountDataSheet } from "@/components/account-data-sheet";
import { ReplayGuideRow } from "@/components/replay-guide-row";
import { SavedPostsRow } from "@/components/saved-post-list";
import { ListHeading } from "@/components/ui/list-row";
import { pickAvatars } from "@/lib/avatar";
import { initial } from "@/lib/events";

function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
}

export default async function MyPage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const displayName =
    (user?.user_metadata?.display_name as string | undefined) || user?.email?.split("@")[0] || "";

  // ユーザーの絞り込みは書かない。DB側（RLS）が自動で限定する
  const [{ data: tabs }, { data: accounts }, { data: savedRows }] = await Promise.all([
    supabase.from("tabs").select("id, name, color, parent_id, created_at").order("sort_order", { ascending: true }),
    supabase.from("official_accounts").select("tab_id, platform, relation, avatar_url, status, enabled"),
    supabase
      .from("saved_posts")
      .select("posts(id, platform, author_name, content_text, permalink, origin, tabs(name, color))")
      .order("created_at", { ascending: false }),
  ]);

  const allTabs = tabs ?? [];
  const firstCreated = allTabs.map((t) => t.created_at).sort()[0];
  const usedDays = firstCreated ? daysSince(firstCreated) + 1 : 0;

  const activeCount = new Map<string, number>();
  for (const a of accounts ?? []) {
    if (a.status === "active" && a.enabled) activeCount.set(a.tab_id, (activeCount.get(a.tab_id) ?? 0) + 1);
  }
  const avatars = pickAvatars(accounts ?? []);
  const oshi = allTabs.map((t) => {
    const n = activeCount.get(t.id) ?? 0;
    return {
      id: t.id,
      name: t.name,
      color: t.color,
      avatarUrl: avatars.get(t.id) ?? null,
      initial: initial(t.name),
      sub: n > 0 ? `${n}か所から集めています` : "集める場所がまだありません",
    };
  });

  type SavedPostRow = {
    posts: {
      id: string;
      platform: "youtube" | "x" | "instagram" | "tiktok" | "website";
      author_name: string | null;
      content_text: string | null;
      permalink: string | null;
      origin: "official" | "fan";
      tabs: { name: string; color: string } | null;
    } | null;
  };
  // ファンの投稿はどこにも出さない
  const savedPosts = ((savedRows ?? []) as unknown as SavedPostRow[])
    .flatMap((r) => (r.posts && r.posts.origin !== "fan" ? [r.posts] : []))
    .map((p) => ({
      id: p.id,
      platform: p.platform,
      authorName: p.author_name,
      text: p.content_text,
      permalink: p.permalink,
      oshiName: p.tabs?.name ?? "",
      oshiColor: p.tabs?.color ?? "#5E636B",
    }));

  const summary = [
    usedDays > 0 && `使いはじめて${usedDays}日`,
    `推し${allTabs.length}人`,
    `保存${savedPosts.length}件`,
  ].filter(Boolean);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      <header className="px-4 pt-2">
        <h1 className="text-large font-bold">マイページ</h1>
        <p className="text-subhead text-fg2">{summary.join("・")}</p>
      </header>

      <MyOshiList oshi={oshi} />

      <ListHeading>そのほか</ListHeading>
      <SavedPostsRow posts={savedPosts} />
      <ReplayGuideRow />
      <AccountDataSheet email={user?.email ?? null} currentName={displayName} />

      <div className="h-8" />
    </div>
  );
}
