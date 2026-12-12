import { NextResponse } from "next/server";
import { ingestDueAccounts, ingestFanPosts } from "@/lib/ingest/run";

// 定期実行（Supabase の pg_cron）と画面の「更新する」ボタンから呼ばれる。
// 定期実行にはログイン情報が無いので、合言葉（INGEST_SECRET）で認証する
export async function POST(request: Request) {
  const secret = process.env.INGEST_SECRET;
  const authHeader = request.headers.get("authorization");

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { tabId } = await request.json().catch(() => ({ tabId: undefined }));

  try {
    const [summaries, fanSummaries] = await Promise.all([
      ingestDueAccounts(tabId),
      ingestFanPosts(tabId),
    ]);
    return NextResponse.json({
      ingested: summaries.length,
      results: summaries.map((s) => ({
        accountId: s.accountId,
        platform: s.platform,
        status: s.result.status,
        newPosts: s.result.posts.length,
        error: s.result.error,
      })),
      fanResults: fanSummaries.map((s) => ({
        tabId: s.tabId,
        status: s.status,
        notableFound: s.notableFound,
        error: s.error,
      })),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
