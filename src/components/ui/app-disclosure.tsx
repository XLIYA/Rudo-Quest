"use client";
import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { AppButton } from "./app-button";
import { cn } from "@/lib/utils/cn";
/** Purpose: Show optional controls or detail on demand.
 * Inputs: Trigger content, panel and optional layout. Output: Accessible disclosure.
 * Side effects: Mounts children only after opening.
 */
export function AppDisclosure({
  label,
  children,
  className,
  triggerClassName,
  variant = "ghost",
  defaultOpen = false,
  onOpenChange,
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
  triggerClassName?: string;
  variant?: "ghost" | "secondary";
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className={cn("min-w-0", className)}>
      <AppButton
        variant={variant}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpen(!open);
          onOpenChange?.(!open);
        }}
        className={cn("w-full justify-between px-2 text-start", triggerClassName)}
      >
        <span className="flex min-w-0 items-center gap-2">{label}</span>
        <ChevronDown
          aria-hidden
          className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")}
        />
      </AppButton>
      <div id={id} hidden={!open} className="min-w-0 pt-2">
        {open && children}
      </div>
    </div>
  );
}
