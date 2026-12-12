import { OshiAvatarFace } from "@/components/oshi-avatar";
import { cn } from "@/lib/utils";

/** 推しの色の点。色だけでは伝わらないので、必ず名前と並べて使う */
export function OshiDot({ color, size = 8, className }: { color: string; size?: 8 | 10 | 12; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("oshi-dot shrink-0", className)}
      style={{ width: size, height: size, background: color }}
    />
  );
}

// sm は文中（推しの名前の横）、md は見出しやボタン、lg は一覧の行
const SIZES = {
  sm: { box: 18, ring: 1.5, text: "text-[9px]" },
  md: { box: 24, ring: 2, text: "text-mini" },
  lg: { box: 36, ring: 2.5, text: "text-subhead" },
} as const;

/** 推しのアイコン（YouTube・X のプロフィール画像）を推しの色の輪で囲んだもの。
 * 画像が無いときは、文中では色の点、それ以外は1文字にする */
export function OshiMark({
  color,
  avatarUrl,
  initial,
  size = "md",
}: {
  color: string;
  avatarUrl: string | null;
  initial: string;
  size?: keyof typeof SIZES;
}) {
  if (!avatarUrl && size === "sm") return <OshiDot color={color} />;
  const s = SIZES[size];
  return (
    <span
      aria-hidden
      className={cn("flex shrink-0 items-center justify-center rounded-full font-semibold", s.text)}
      style={{ width: s.box, height: s.box, padding: s.ring + 1, boxShadow: `inset 0 0 0 ${s.ring}px ${color}` }}
    >
      <OshiAvatarFace avatarUrl={avatarUrl} initial={initial} />
    </span>
  );
}
