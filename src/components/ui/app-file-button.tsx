"use client";
import { useRef, type ChangeEventHandler } from "react";
import { Upload } from "lucide-react";
import { AppButton } from "./app-button";

/** Purpose: Select one file with a keyboard-accessible app button.
 * Inputs: Allowed types, labels, pending state and change handler.
 * Output: Native file chooser and themed trigger. Side effects: Opens the system picker.
 */
export function AppFileButton({
  accept,
  label,
  children,
  disabled,
  onChange,
  className,
}: {
  accept: string;
  label: string;
  children: string;
  disabled?: boolean;
  onChange: ChangeEventHandler<HTMLInputElement>;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={ref}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-label={label}
        accept={accept}
        onChange={onChange}
        disabled={disabled}
      />
      <AppButton
        variant="secondary"
        size="sm"
        className={className}
        disabled={disabled}
        onClick={() => ref.current?.click()}
      >
        <Upload className="size-4 shrink-0" aria-hidden />
        {children}
      </AppButton>
    </>
  );
}
