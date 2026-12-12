import { isSupabaseConfigured } from "@/lib/supabase/config";
import { SetupNotice } from "@/components/setup-notice";
import { CalendarScreen } from "@/components/calendar-screen";
import { loadOshiView } from "@/lib/oshi-data";

export default async function CalendarPage({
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

  return <CalendarScreen view={view} today={today} initialOshiId={selected?.id ?? null} />;
}
