"use client";

import { usePathname, useRouter } from "next/navigation";

type IconProps = { filled: boolean };

function HomeIcon({ filled }: IconProps) {
  return (
    <svg aria-hidden width="26" height="24" viewBox="0 0 26 24">
      <path
        d="M3 11L13 2.5 23 11v10.5a1 1 0 0 1-1 1h-5.5v-7h-7v7H4a1 1 0 0 1-1-1z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CalendarIcon({ filled }: IconProps) {
  return (
    <svg aria-hidden width="26" height="24" viewBox="0 0 26 24">
      <rect x="3" y="4" width="20" height="18" rx="4" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" />
      <path
        d="M3 9.5h20M8.5 1.5v5M17.5 1.5v5"
        stroke={filled ? "var(--c-bg)" : "currentColor"}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PersonIcon({ filled }: IconProps) {
  const fill = filled ? "currentColor" : "none";
  return (
    <svg aria-hidden width="26" height="24" viewBox="0 0 26 24">
      <circle cx="13" cy="7.5" r="5" fill={fill} stroke="currentColor" strokeWidth="2" />
      <path
        d="M3.5 22.5c.8-5 4.6-8 9.5-8s8.7 3 9.5 8z"
        fill={fill}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const ITEMS = [
  { href: "/", label: "ホーム", Icon: HomeIcon },
  { href: "/calendar", label: "カレンダー", Icon: CalendarIcon },
  { href: "/mypage", label: "マイページ", Icon: PersonIcon },
];

/** iPhone の標準のタブバー。画面の移動だけに使い、操作ボタンは置かない */
export function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();

  // 推しの絞り込みは画面を移っても引き継ぐ。ホームで1人に絞ってカレンダーを開く流れが自然なので
  function go(href: string) {
    const oshi = new URLSearchParams(window.location.search).get("oshi");
    router.push(oshi && href !== "/mypage" ? `${href}?oshi=${oshi}` : href);
  }

  return (
    <nav
      aria-label="画面の切り替え"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-separator bg-bar pb-(--safe-bottom) backdrop-blur-xl backdrop-saturate-[1.8]"
    >
      {ITEMS.map(({ href, label, Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <button
            key={href}
            type="button"
            onClick={() => go(href)}
            aria-current={active ? "page" : undefined}
            // タブ名は端末の文字拡大に合わせて大きくしない（iOS のタブバーと同じ）
            className={
              "flex min-h-(--tabbar-height) flex-col items-center justify-center text-[11px] leading-[1.2] transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55 " +
              (active ? "font-bold text-foreground" : "font-medium text-fg2")
            }
          >
            <Icon filled={active} />
            {label}
          </button>
        );
      })}
    </nav>
  );
}
