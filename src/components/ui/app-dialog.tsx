"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import { AppIconButton } from "./app-icon-button";

export type AppDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  headerExtra?: ReactNode;
  className?: string;
  children: ReactNode;
};

/**
 * Purpose: Render a spacious centered modal dialog.
 * Inputs: Controlled open state, title, optional description, and content.
 * Output: Accessible Radix dialog with a responsive work area.
 * Side effects: Locks focus while open.
 */
export function AppDialog({
  open,
  onOpenChange,
  title,
  description,
  headerExtra,
  className,
  children,
}: AppDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px]" />
        <Dialog.Content
          className={cn(
            "dialog-surface fixed left-1/2 top-1/2 z-50 max-h-[92dvh] w-[min(96vw,62rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border-2 border-border-strong bg-surface p-4 shadow-[var(--shadow-overlay)] sm:p-6",
            className,
          )}
        >
          <div
            className={cn(
              "mb-5 flex items-center justify-between gap-3 border-b-2 border-border pb-4",
              headerExtra &&
                "sticky -top-4 z-20 -mx-4 -mt-4 bg-surface px-4 py-3 sm:-top-6 sm:-mx-6 sm:-mt-6 sm:px-6",
            )}
          >
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
              <Dialog.Title className="text-2xl font-semibold tracking-[-0.02em]">
                {title}
              </Dialog.Title>
              {headerExtra}
              {description ? (
                <Dialog.Description className="mt-1 text-sm text-text-secondary">
                  {description}
                </Dialog.Description>
              ) : null}
            </div>
            <Dialog.Close asChild>
              <AppIconButton className="shrink-0" label="Close dialog">
                <X className="size-5" />
              </AppIconButton>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
