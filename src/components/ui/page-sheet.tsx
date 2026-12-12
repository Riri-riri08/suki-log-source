"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { cn } from "@/lib/utils";

/** 画面のほぼ全体を覆うシート（iOS の「ページシート」）。上端は左にキャンセル、中央に名前 */
export function PageSheet(props: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root {...props} />;
}

export function PageSheetTrigger(props: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger {...props} />;
}

export function PageSheetContent({
  title,
  left,
  children,
  footer,
  className,
}: {
  title: string;
  left: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-scrim duration-(--motion-base) ease-(--ease-out) data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
      <DialogPrimitive.Popup
        className={cn(
          // 手前の層なので背景を一段明るくする（.sheet でダークの面の色も変わる）
          "sheet fixed inset-x-0 top-[calc(var(--safe-top)+10px)] bottom-0 z-50 mx-auto flex max-w-2xl flex-col rounded-t-[12px] bg-elevated text-foreground outline-none duration-(--motion-base) ease-(--ease-out) data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom",
          className,
        )}
      >
        <div className="grid min-h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-separator px-2">
          <div className="justify-self-start">{left}</div>
          <DialogPrimitive.Title className="text-body font-semibold">{title}</DialogPrimitive.Title>
          <span />
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
        {footer && <div className="shrink-0 px-4 pt-4 pb-[calc(var(--safe-bottom)+16px)]">{footer}</div>}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

/** シート上端の文字だけのボタン（キャンセル・取り消す） */
export function SheetTextButton({ className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        "flex min-h-11 items-center px-2 text-body transition-opacity duration-(--motion-fast) ease-(--ease-out) active:opacity-55",
        className,
      )}
      {...props}
    />
  );
}
