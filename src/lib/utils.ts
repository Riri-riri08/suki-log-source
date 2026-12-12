import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// 文字サイズの名前（text-body など）を教えておく。
// 教えないと text-body を「色」と誤解して、同じ要素の文字色を消してしまう
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        { text: ["meta", "caption", "body", "ui", "heading", "title", "display", "count"] },
      ],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
