"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import type { Route } from "next";
import { AppButton } from "@/components/ui/app-button";

type MobileAddTaskProps =
  { href: Route; onAdd?: never } | { href?: never; onAdd: () => void };

/**
 * Purpose: Float quick creation above the compact navigation without taking a tab slot.
 * Inputs: A weekly planner destination or a project-scoped creation action.
 * Output: A mobile-only, labelled link or button.
 * Side effects: Opens the corresponding task editor when tapped.
 */
export function MobileAddTask({ href, onAdd }: MobileAddTaskProps) {
  const icon = <Plus className="size-6" strokeWidth={2.5} aria-hidden="true" />;
  return (
    <AppButton
      data-mobile-add-task=""
      className="fixed end-[calc(1rem+env(safe-area-inset-right,0px))] bottom-[calc(var(--shell-nav-height)+0.875rem)] z-20 size-12 rounded-full p-0 md:hidden"
      asChild={!!href}
      onClick={onAdd}
      aria-label="Add task"
    >
      {href ? <Link href={href}>{icon}</Link> : icon}
    </AppButton>
  );
}
