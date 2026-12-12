import { isSupabaseConfigured } from "@/lib/supabase/config";
import { SetupNotice } from "@/components/setup-notice";
import { HomeScreen } from "@/components/home-screen";
import { loadOshiView } from "@/lib/oshi-data";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ oshi?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const { oshi } = await searchParams;
  const today = new Date();
  const view = await loadOshiView(today);
  const selected = view.oshi.find((o) => o.id === oshi) ?? null;

  return <HomeScreen view={view} today={today} initialOshiId={selected?.id ?? null} />;
}
