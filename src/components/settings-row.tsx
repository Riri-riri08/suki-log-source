import { SheetTrigger } from "@/components/ui/sheet";
import { Chevron, PRESSABLE, ROW } from "@/components/ui/list-row";
import { cn } from "@/lib/utils";

/** マイページの「そのほか」の1行。押すとシートが開く */
export function SettingsRow({ label, sub }: { label: string; sub?: string }) {
  return (
    <SheetTrigger
      render={
        <button type="button" className={cn(ROW, PRESSABLE)}>
          <span className="min-w-0 flex-1 text-body">{label}</span>
          {sub && <span className="min-w-0 text-subhead [overflow-wrap:anywhere] text-fg2">{sub}</span>}
          <Chevron />
        </button>
      }
    />
  );
}
