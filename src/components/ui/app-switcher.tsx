import { AppButton } from "./app-button";
import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
/** Purpose: Select one of several views with equal-width controls.
 * Inputs: Group label, active choice, options, change handler and optional tab panel ID prefix.
 * Output: Responsive navigation. Side effects: Invokes onChange.
 */
export function AppSwitcher({
  label,
  value,
  options,
  onChange,
  className,
  tabGroup,
}: {
  label: string;
  value: string;
  options: { value: string; label: ReactNode; icon?: ReactNode }[];
  onChange: (value: string) => void;
  className?: string;
  tabGroup?: string;
}) {
  if (tabGroup) {
    const moveFocus = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
      const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
      let next: number;
      switch (event.key) {
        case "Home":
          next = 0;
          break;
        case "End":
          next = options.length - 1;
          break;
        case "ArrowLeft":
        case "ArrowRight":
          next =
            (index + ((event.key === "ArrowRight") !== rtl ? 1 : -1) + options.length) %
            options.length;
          break;
        default:
          return;
      }
      event.preventDefault();
      event.currentTarget.parentElement
        ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
        [next]?.focus();
      onChange(options[next]!.value);
    };
    return (
      <div
        role="tablist"
        aria-label={label}
        className={cn(
          "grid min-w-0 grid-flow-col auto-cols-fr gap-1 rounded-lg border-2 border-border-strong bg-surface-muted p-1 shadow-[0_3px_0_var(--ink)]",
          className,
        )}
      >
        {options.map((item, index) => {
          const selected = item.value === value;
          return (
            <AppButton
              key={item.value}
              id={tabGroup + "-tab-" + item.value}
              role="tab"
              aria-selected={selected}
              aria-controls={tabGroup + "-panel-" + item.value}
              tabIndex={selected ? 0 : -1}
              variant="plain"
              onKeyDown={(event) => moveFocus(event, index)}
              onClick={() => onChange(item.value)}
              className={cn(
                "relative flex min-h-11 items-center justify-center gap-1.5 rounded-md px-2 py-2 text-center text-xs font-bold leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-quest sm:gap-2 sm:px-4 sm:text-sm",
                selected
                  ? "bg-brand text-quest-contrast shadow-[0_2px_0_var(--ink)] after:absolute after:bottom-1 after:h-0.5 after:w-6 after:rounded-full after:bg-current"
                  : "text-text-secondary hover:bg-surface hover:text-text-primary",
              )}
            >
              {item.icon}
              <span>{item.label}</span>
            </AppButton>
          );
        })}
      </div>
    );
  }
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
