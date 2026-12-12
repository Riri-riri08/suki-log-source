"use client";

import { useState } from "react";
import { PLATFORM_SHORT_NAME } from "@/lib/platforms";
import { SaveButton } from "@/components/save-button";
import { OshiDot } from "@/components/oshi-mark";
import { PageSheet, PageSheetContent, PageSheetTrigger, SheetTextButton } from "@/components/ui/page-sheet";
import { Chevron, PRESSABLE, ROW } from "@/components/ui/list-row";
import { cn } from "@/lib/utils";
import type { PlatformKind } from "@/lib/supabase/types";

export interface SavedPost {
  id: string;
  platform: PlatformKind;
  authorName: string | null;
  text: string | null;
  permalink: string | null;
  oshiName: string;
  oshiColor: string;
}

/** マイページの「保存した投稿」の行と、押すと開く一覧 */
export function SavedPostsRow({ posts }: { posts: SavedPost[] }) {
  const [open, setOpen] = useState(false);
  return (
    <PageSheet open={open} onOpenChange={setOpen}>
      <PageSheetTrigger
        render={
          <button type="button" className={cn(ROW, PRESSABLE)}>
            <span className="flex-1 text-body">保存した投稿</span>
            <span className="text-subhead text-fg2">{posts.length}件</span>
            <Chevron />
          </button>
        }
      />
      <PageSheetContent title="保存した投稿" left={<SheetTextButton onClick={() => setOpen(false)}>閉じる</SheetTextButton>}>
        <div className="flex flex-col pb-[calc(var(--safe-bottom)+16px)]">
          {posts.length === 0 && (
            <p className="px-4 pt-6 text-subhead text-fg2">予定の元になった投稿の ☆ を押すと、ここに保存されます。</p>
          )}
          {posts.map((post) => (
            <div key={post.id} className={cn(ROW, "items-start")}>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-x-2 text-caption text-fg2">
                  <OshiDot color={post.oshiColor} />
                  {post.authorName ?? post.oshiName}・{PLATFORM_SHORT_NAME[post.platform]}
                </span>
                <span className="text-body [overflow-wrap:anywhere]">{post.text}</span>
                {post.permalink && (
                  <a
                    href={post.permalink}
                    target="_blank"
                    rel="noreferrer"
                    className="-my-2 flex min-h-11 items-center self-start text-subhead font-semibold"
                  >
                    {PLATFORM_SHORT_NAME[post.platform]}で開く
                  </a>
                )}
              </span>
              <SaveButton postId={post.id} initialSaved />
            </div>
          ))}
        </div>
      </PageSheetContent>
    </PageSheet>
  );
}
