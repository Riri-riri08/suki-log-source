import type { IngestResult } from "./types";

/**
 * InstagramとTikTokは2026年時点で、他人のアカウントを取得する正規の方法が無い
 * （Instagramは Meta の審査が必要、TikTokは学術研究用のみ）。対応できるまで空のまま返す。
 * 対応できないことを画面に明示するため、状態を unsupported にする
 */
export async function fetchUnsupportedPlatform(): Promise<IngestResult> {
  return { status: "unsupported", posts: [] };
}
