import { AppButton } from "./app-button";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
/** Purpose: Select one of several views with equal-width controls.
 * Inputs: Group label, active choice, options and change handler.
 * Output: Responsive navigation. Side effects: Invokes onChange.
 */
export function AppSwitcher({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: string;
  options: { value: string; label: ReactNode; icon?: ReactNode }[];
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn("grid min-w-0 grid-flow-col auto-cols-fr gap-2 pb-1", className)}
    >
      {options.map((item) => (
        <AppButton
          key={item.value}
          variant={value === item.value ? "primary" : "secondary"}
          aria-pressed={value === item.value}
          className="min-w-0 gap-1 px-1 text-xs [overflow-wrap:normal] max-[365px]:[&>svg]:hidden sm:gap-2 sm:px-3 sm:text-sm"
          onClick={() => onChange(item.value)}
        >
          {item.icon}
          {item.label}
        </AppButton>
      ))}
    </nav>
  );
}
