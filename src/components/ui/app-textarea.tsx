import { forwardRef, useId, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

export type AppTextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  error?: string;
};

/**
 * Purpose: Render a labeled textarea with consistent validation styling.
 * Inputs: Native textarea props, optional label, and error message.
 * Output: Accessible textarea.
 * Side effects: None.
 */
export const AppTextarea = forwardRef<HTMLTextAreaElement, AppTextareaProps>(
  ({ label, error, className, id, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? props.name ?? generatedId;
    const errorId = `${inputId}-error`;
    return (
      <label
        htmlFor={inputId}
        className="grid min-w-0 grid-cols-1 gap-1.5 text-sm font-medium text-text-primary"
      >
        {label ? <span>{label}</span> : null}
        <textarea
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : props["aria-describedby"]}
          className={cn(
            "neo-input min-h-28 w-full min-w-0 resize-y text-start [overflow-wrap:anywhere] bg-surface px-3 py-2 text-sm text-text-primary outline-none transition-colors placeholder:text-text-tertiary focus:border-brand focus:shadow-[0_3px_0_var(--ink)]",
            error ? "border-error" : null,
            className,
          )}
          {...props}
          dir={props.dir ?? "auto"}
        />
        {error ? (
          <span id={errorId} role="alert" className="text-xs font-medium text-error">
            {error}
          </span>
        ) : null}
      </label>
    );
  },
);
AppTextarea.displayName = "AppTextarea";
