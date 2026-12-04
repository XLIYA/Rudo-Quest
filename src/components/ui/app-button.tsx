import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border-2 border-transparent px-4 text-sm font-semibold shadow-[0_3px_0_var(--ink)] transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:translate-y-[3px] active:shadow-none disabled:pointer-events-none disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-quest",
  {
    variants: {
      variant: {
        plain: "",
        primary:
          "neo-button border-brand-hover bg-brand text-quest-contrast hover:bg-brand-hover",
        secondary:
          "neo-button border-border-strong bg-surface text-text-primary hover:border-quest-muted hover:bg-quest-soft",
        ghost:
          "border-0 text-text-secondary shadow-none hover:bg-surface-muted hover:text-text-primary active:translate-y-0",
        danger:
          "neo-button border-error-contrast bg-error text-error-contrast hover:opacity-90",
      },
      size: {
        sm: "min-h-11 px-3 text-xs",
        md: "min-h-11 px-4",
        lg: "min-h-12 px-5",
      },
    },

    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type AppButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

/**
 * Purpose: Provide the local typed button wrapper used throughout Rudo Quest.
 * Inputs: Native button props, variant, size, and optional Radix Slot behavior.
 * Output: Styled accessible button.
 * Side effects: None.
 */
export const AppButton = forwardRef<HTMLButtonElement, AppButtonProps>(
  ({ className, variant, size, asChild, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    const buttonProps = asChild ? props : { type: "button" as const, ...props };
    return (
      <Comp
        ref={ref}
        className={cn(
          variant === "plain"
            ? "min-w-0 text-start focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-55"
            : buttonVariants({ variant, size }),
          className,
        )}
        {...buttonProps}
      />
    );
  },
);
AppButton.displayName = "AppButton";
