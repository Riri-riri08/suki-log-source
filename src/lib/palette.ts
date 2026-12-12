// 推しの色はDBに文字列で入っているので、Tailwindのクラスにはできない。画面では style で直接指定する

/** 推しの色の選択肢。見分けやすい8色に絞っている（以前の 12色×3トーンは似た色が多かった） */
export const OSHI_SWATCHES = [
  { hex: "#FF5FA2", name: "ピンク" },
  { hex: "#E5484D", name: "赤" },
  { hex: "#F59E0B", name: "黄" },
  { hex: "#14B88A", name: "緑" },
  { hex: "#0BB5D4", name: "水色" },
  { hex: "#1F7AE0", name: "青" },
  { hex: "#6366F1", name: "藍" },
  { hex: "#8B5CF6", name: "紫" },
] as const;

/** 8色のどれかなら名前、それ以外（以前の色・自由入力）なら null */
export function colorName(color: string): string | null {
  return OSHI_SWATCHES.find((s) => s.hex.toLowerCase() === color.toLowerCase())?.name ?? null;
}

/** 新しい推しの色を自動で決める。まだ誰も使っていない色を先に使う */
export function nextTabColor(existingColors: string[]): string {
  const used = existingColors.map((c) => c.toLowerCase());
  let best: string = OSHI_SWATCHES[0].hex;
  let bestCount = Infinity;
  for (const { hex } of OSHI_SWATCHES) {
    const count = used.filter((c) => c === hex.toLowerCase()).length;
    if (count < bestCount) {
      bestCount = count;
      best = hex;
    }
  }
  return best;
}
