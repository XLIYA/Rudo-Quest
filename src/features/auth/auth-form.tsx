"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import type { Route } from "next";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import * as z from "zod/mini";
import { AppToast } from "@/components/ui/app-toast";
import { apiMutation, normalizeApiClientError } from "@/lib/api/client";
import { AppButton } from "@/components/ui/app-button";
import { AppIconButton } from "@/components/ui/app-icon-button";
import { AppInput } from "@/components/ui/app-input";
import { EmailRecoveryActions } from "./email-recovery";

// Our browser CSP disallows eval. Skip Zod's dynamic-code probe before building schemas.
if (typeof window !== "undefined") z.config({ jitless: true });

const loginSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().check(z.minLength(1, "Enter your password.")),
});

const signupSchema = z.extend(loginSchema, {
  displayName: z
    .string()
    .check(
      z.minLength(2, "Use at least 2 characters."),
      z.maxLength(60, "Use at most 60 characters."),
    ),
  password: z
    .string()
    .check(
      z.minLength(8, "Use at least 8 characters."),
      z.maxLength(128, "Use at most 128 characters."),
    ),
});

type AuthValues = {
  email: string;
  password: string;
  displayName?: string;
};

type SignupResult = {
  ok: true;
  requiresEmailVerification: boolean;
};

/**
 * Purpose: Restrict post-login navigation to a same-origin relative route.
 * Inputs: Optional next query value.
 * Output: Safe typed route, defaulting to dashboard.
 * Side effects: None.
 * Business rule: Protocol-relative and cross-origin redirects are rejected.
 */
export function getSafePostLoginPath(next: string | null): Route {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/dashboard";
  try {
    const parsed = new URL(next, "https://rudo.local");
    if (parsed.origin !== "https://rudo.local") return "/dashboard";
    return `${parsed.pathname}${parsed.search}${parsed.hash}` as Route;
  } catch {
    return "/dashboard";
  }
}

/**
 * Purpose: Render and submit login/signup forms through the central browser API client.
 * Inputs: Auth mode.
 * Output: Accessible auth form.
 * Side effects: Calls auth API routes, redirects on success, shows toasts on failure.
 */
export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const search = useSearchParams();
  const [passwordVisible, setPasswordVisible] = useState(false);
  const schema = mode === "login" ? loginSchema : signupSchema;
  const form = useForm<AuthValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: "",
      password: "",
      ...(mode === "signup" ? { displayName: "" } : {}),
    },
  });

  const submit = form.handleSubmit(async (values) => {
    try {
      const result = await apiMutation<{ ok: true } | SignupResult>(
        "post",
        mode === "login" ? "/api/auth/signin" : "/api/auth/signup",
        mode === "signup"
          ? {
              ...values,
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            }
          : values,
      );
      if (
        mode === "signup" &&
        "requiresEmailVerification" in result &&
        result.requiresEmailVerification
      ) {
        window.location.replace("/verify-email");
      } else {
        window.location.replace(getSafePostLoginPath(search.get("next")));
      }
    } catch (error) {
      const normalized = normalizeApiClientError(error);
      AppToast(normalized.message, "error");
    }
  });

  return (
    <div>
      <form onSubmit={submit} className="grid gap-4">
        {mode === "signup" ? (
          <AppInput
            label="Display name"
            autoComplete="name"
            error={form.formState.errors.displayName?.message}
            {...form.register("displayName")}
          />
        ) : null}
        <AppInput
          label="Email"
          type="email"
          autoComplete="email"
          error={form.formState.errors.email?.message}
          {...form.register("email")}
        />
        <AppInput
          label="Password"
          type={passwordVisible ? "text" : "password"}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          error={form.formState.errors.password?.message}
          endAdornment={
            <AppIconButton
              label={passwordVisible ? "Hide password" : "Show password"}
              aria-pressed={passwordVisible}
              className="rounded-l-none"
              onClick={() => setPasswordVisible((visible) => !visible)}
            >
              {passwordVisible ? (
                <EyeOff aria-hidden="true" className="size-4.5" />
              ) : (
                <Eye aria-hidden="true" className="size-4.5" />
              )}
            </AppIconButton>
          }
          {...form.register("password")}
        />
        <AppButton type="submit" disabled={form.formState.isSubmitting}>
          {mode === "login" ? "Sign in" : "Create account"}
        </AppButton>
      </form>
      {mode === "login" ? <EmailRecoveryActions /> : null}
    </div>
  );
}
