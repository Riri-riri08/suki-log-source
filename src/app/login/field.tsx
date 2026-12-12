/** ログイン画面の入力欄とボタン。はじめの案内と同じ見た目にそろえている */

export const FIELD_CLASS =
  "h-13 w-full rounded-md bg-card px-4 text-body shadow-[inset_0_0_0_1.5px_var(--hairline)] outline-none placeholder:text-ink-3";

export const SUBMIT_CLASS =
  "h-14 w-full rounded-full bg-foreground text-body font-bold text-background disabled:opacity-40";

export function Field({
  id,
  label,
  ...props
}: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-caption font-medium text-ink-2">
        {label}
      </label>
      <input id={id} className={FIELD_CLASS} {...props} />
    </div>
  );
}
