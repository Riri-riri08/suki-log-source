import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

/**
 * 管理者権限のクライアント。RLSを無視して全データにアクセスできる。
 * サーバー側からのみ使うこと。SUPABASE_SERVICE_ROLE_KEY は絶対にブラウザに渡さない
 */
export function createAdminClient() {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}
