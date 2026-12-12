import { BottomNav } from "@/components/bottom-nav";
import { FirstRunGuide } from "@/components/first-run-guide";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) {
    return <div className="flex flex-1 flex-col pb-24">{children}</div>;
  }

  const supabase = await createClient();
  const { count } = await supabase.from("tabs").select("id", { count: "exact", head: true });

  return (
    <div className="flex flex-1 flex-col pt-(--safe-top) pb-[calc(var(--tabbar-height)+var(--safe-bottom)+32px)]">
      {children}
      <FirstRunGuide hasOshi={(count ?? 0) > 0} />
      <BottomNav />
    </div>
  );
}
