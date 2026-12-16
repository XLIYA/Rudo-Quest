"use client";

import * as Tooltip from "@radix-ui/react-tooltip";
import { useState, useRef, type ReactNode } from "react";

export type AppTooltipProps = {
  label: string;
  tapToOpen?: boolean;
  children: ReactNode;
};

/**
 * Purpose: Provide accessible hover/focus explanatory text.
 * Inputs: Label, trigger child and optional tap support for dedicated info buttons.
 * Output: Radix tooltip.
 * Side effects: None.
 */
export function AppTooltip({ label, children, tapToOpen }: AppTooltipProps) {
  const [open, setOpen] = useState(false);
  const wasOpen = useRef(false);
  return (
    <Tooltip.Provider delayDuration={300}>
      <Tooltip.Root
        open={tapToOpen ? open : undefined}
        onOpenChange={tapToOpen ? setOpen : undefined}
      >
        <Tooltip.Trigger
          asChild
          onPointerDown={
            tapToOpen
              ? () => {
                  wasOpen.current = open;
                }
              : undefined
          }
          onClick={
            tapToOpen
              ? (event) => {
                  // Radix closes on pointer down. A completed tap should toggle the original state.
                  event.preventDefault();
                  setOpen(event.detail === 0 ? !open : !wasOpen.current);
                }
              : undefined
          }
        >
          {children}
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            sideOffset={4}
            collisionPadding={8}
            className="z-[80] max-w-[min(20rem,calc(100vw-1rem))] [overflow-wrap:anywhere] rounded-md bg-text-primary px-2.5 py-1.5 text-xs text-background shadow-[var(--shadow-surface)]"
          >
            {label}
            <Tooltip.Arrow className="fill-text-primary" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
