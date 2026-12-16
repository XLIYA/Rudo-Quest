import * as Sentry from "@sentry/nextjs";
import { cache } from "react";
import { AppError } from "@/lib/api/errors";
import { createSupabaseAdminClient } from "@/lib/auth/supabase";
import { getServerEnv, getSupabaseAdminKey } from "@/lib/env/server";
import {
  displayNameSchema,
  timeZoneSchema,
  uploadMetadataSchema,
} from "@/lib/validation/common";
import type {
  BannerPresetKey,
  ProfileDto,
  ProfileSummary,
  ThemePreference,
} from "@/types/domain";
import {
  assertProfileAssetBytes,
  createProfileAssetUrlMap,
  profileAssetUrl,
} from "@/server/profile-assets";
import {
  findProfileById,
  isHandleAvailable,
  suggestUsers,
  updateProfileAssets,
  updateProfileIdentity,
  updateProfilePreferences,
  upsertProfile,
} from "@/server/repositories/profile-repository";
import {
  commitProfileAssetUpload,
  createProfileAssetUpload,
  hasPendingProfileAssetUpload,
} from "@/server/repositories/profile-upload-repository";
import { findProjectRole } from "@/server/repositories/project-repository";
import { assertProjectRole } from "@/server/policies/project-policy";
import { writeStructuredLog } from "@/server/observability/structured-log";

/**
 * Purpose: Retire a replaced private profile object with one immediate retry.
 * Inputs: Supabase Storage object path.
 * Output: Promise resolving after deletion or captured failure.
 * Side effects: Deletes from private storage and reports persistent cleanup failures.
 * Failure behavior: Does not roll back the already-committed profile update.
 */
async function removeRetiredProfileAsset(path: string): Promise<void> {
  const storage = createSupabaseAdminClient().storage.from("profile-assets");
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { error } = await storage.remove([path]);
    if (!error) return;
    lastError = error;
  }
  Sentry.captureException(lastError, {
    tags: { operation: "retired-profile-asset-cleanup" },
  });
}

/**
 * Purpose: Derive a safe default handle from an email address.
 * Inputs: User email and auth ID.
 * Output: Lowercase handle candidate.
 * Side effects: None.
 */
export function deriveHandle(email: string, id: string): string {
  const local =
    email
      .split("@")[0]
      ?.toLowerCase()
      .replace(/[^a-z0-9_-]/g, "-") ?? "rudo";
  const trimmed = local.replace(/-+/g, "-").slice(0, 20).replace(/^-|-$/g, "");
  return `${trimmed || "rudo"}-${id.slice(0, 6).toLowerCase()}`;
}

/**
 * Purpose: Create the application profile for a verified Supabase user.
 * Inputs: Auth user ID, email, and optional display name.
 * Output: Profile row.
 * Side effects: Inserts profile once; no-op when present.
 * Failure behavior: Propagates database validation errors as safe API failures upstream.
 */
export async function ensureProfileForAuthUser(input: {
  id: string;
  email: string;
  displayName?: unknown;
  timeZone?: unknown;
}) {
  const emailName = input.email.split("@")[0]?.slice(0, 60) ?? "";
  const fallbackName = displayNameSchema.safeParse(emailName).success
    ? emailName
    : "Rudo Explorer";
  const parsedDisplayName = displayNameSchema.safeParse(input.displayName);
  const parsedTimeZone = timeZoneSchema.safeParse(input.timeZone);
  return upsertProfile({
    id: input.id,
    email: input.email,
    handle: deriveHandle(input.email, input.id),
    displayName: parsedDisplayName.success ? parsedDisplayName.data : fallbackName,
    timeZone: parsedTimeZone.success
      ? parsedTimeZone.data
      : Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  });
}

// Share only within a server render. Calendar queries can start while private
// avatar and banner URLs are still being signed for the account menu.
const readProfile = cache(async (userId: string) => {
  const profile = await findProfileById(userId);
  if (!profile) throw new AppError("NOT_FOUND", 404, "Profile not found.");
  return profile;
});

/** Purpose: Resolve calendar boundaries independently of profile assets.
 * Inputs: Verified viewer ID. Output: Stored time zone. Side effects: Reads the profile.
 */
export async function getProfileTimeZone(userId: string) {
  return (await readProfile(userId)).timeZone;
}

/**
 * Purpose: Read the current user's application profile.
 * Inputs: User ID.
 * Output: Profile row.
 * Side effects: Reads database.
 * Failure behavior: Throws NOT_FOUND when profile bootstrap failed.
 */
export async function getMyProfile(userId: string) {
  return serializeProfile(await readProfile(userId));
}

/**
 * Purpose: Update current user's display name and handle.
 * Inputs: User ID and validated identity fields.
 * Output: Updated profile row.
 * Side effects: Writes profile identity fields.
 * Failure behavior: Throws CONFLICT for duplicate handles.
 */
export async function updateMyProfile(
  userId: string,
  values: { displayName?: string; handle?: string },
) {
  if (values.handle && !(await isHandleAvailable(values.handle, userId))) {
    throw new AppError("CONFLICT", 409, "Handle is already in use.", {
      handle: ["Handle is already in use."],
    });
  }
  const profile = await updateProfileIdentity(userId, values);
  if (!profile) throw new AppError("NOT_FOUND", 404, "Profile not found.");
  return serializeProfile(profile);
}

/**
 * Purpose: Update theme, timezone, and notification preferences.
 * Inputs: User ID and validated preference fields.
 * Output: Updated profile row.
 * Side effects: Writes profile preferences.
 */
export async function updateMyPreferences(
  userId: string,
  values: Parameters<typeof updateProfilePreferences>[1],
) {
  const profile = await updateProfilePreferences(userId, values);
  if (!profile) throw new AppError("NOT_FOUND", 404, "Profile not found.");
  return serializeProfile(profile);
}

/**
 * Purpose: Search public user suggestions for invitation flows.
 * Inputs: Search query and optional project exclusion.
 * Output: Profile summaries.
 * Side effects: Reads profiles.
 */
export async function searchUserSuggestions(input: {
  userId: string;
  q: string;
  excludeProjectId?: string;
  memberProjectId?: string;
}): Promise<ProfileSummary[]> {
  if (input.excludeProjectId && input.memberProjectId) {
    throw new AppError("BAD_REQUEST", 400, "Choose one project filter.");
  }
  if (input.excludeProjectId) {
    assertProjectRole(
      await findProjectRole(input.excludeProjectId, input.userId),
      "ADMIN",
    );
  }
  if (input.memberProjectId) {
    assertProjectRole(
      await findProjectRole(input.memberProjectId, input.userId),
      "VIEWER",
    );
  }
  return suggestUsers(input);
}

/**
 * Purpose: Create a signed Supabase Storage upload URL for avatar or banner assets.
 * Inputs: User ID, target kind, and validated image metadata.
 * Output: Storage path and signed URL.
 * Side effects: Creates a short-lived upload URL in Supabase Storage.
 * Failure behavior: Throws integration error when Supabase admin storage is unavailable.
 */
export async function createProfileUploadUrl(
  userId: string,
  kind: "avatar" | "banner",
  metadata: unknown,
): Promise<{ path: string; signedUrl: string; token: string }> {
  const parsed = uploadMetadataSchema.parse(metadata);
  const extension = parsed.contentType.split("/")[1];
  const path = `${userId}/${kind}-${crypto.randomUUID()}.${extension}`;
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.storage
    .from("profile-assets")
    .createSignedUploadUrl(path, { upsert: false });
  if (error || !data) {
    const storageError =
      typeof error === "object" && error !== null
        ? (error as { name?: unknown; status?: unknown; statusCode?: unknown })
        : {};
    const failure = error ?? new Error("Supabase Storage returned no upload URL.");
    writeStructuredLog("profile_upload_url_failed", {
      kind,
      storageErrorName:
        typeof storageError.name === "string" ? storageError.name.slice(0, 80) : null,
      storageStatus:
        typeof storageError.status === "number" || typeof storageError.status === "string"
          ? String(storageError.status).slice(0, 20)
          : null,
      storageStatusCode:
        typeof storageError.statusCode === "number" ||
        typeof storageError.statusCode === "string"
          ? String(storageError.statusCode).slice(0, 80)
          : null,
    });
    Sentry.captureException(failure, {
      tags: { operation: "profile-upload-url", assetKind: kind },
    });
    throw new AppError(
      "INTERNAL_ERROR",
      502,
      "Profile image storage is temporarily unavailable.",
      undefined,
      { cause: failure },
    );
  }
  await createProfileAssetUpload({
    userId,
    path,
    kind,
    expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
  });
  return { path, signedUrl: data.signedUrl, token: data.token };
}

/**
 * Purpose: Persist uploaded avatar/banner paths and remove old assets after replacement.
 * Inputs: User ID, asset kind, and new storage path.
 * Output: Updated profile row.
 * Side effects: Updates profile and best-effort deletes previous Supabase Storage object.
 */
export async function commitProfileAsset(
  userId: string,
  kind: "avatar" | "banner",
  path: string | null,
) {
  if (path) {
    if (!(await hasPendingProfileAssetUpload({ userId, kind, path }))) {
      throw new AppError("BAD_REQUEST", 400, "Upload is invalid or expired.");
    }
    await assertProfileAssetBytes(userId, kind, path);
  }
  const current = await findProfileById(userId);
  if (!current) throw new AppError("NOT_FOUND", 404, "Profile not found.");
  const oldPath = kind === "avatar" ? current.avatarPath : current.bannerPath;
  const values =
    kind === "avatar"
      ? { avatarPath: path }
      : { bannerPath: path, bannerPresetKey: null };
  const updated = path
    ? await commitProfileAssetUpload({ userId, kind, path }, values)
    : await updateProfileAssets(userId, values);
  if (!updated) throw new AppError("NOT_FOUND", 404, "Profile not found.");
  const env = getServerEnv();
  if (oldPath && oldPath !== path && getSupabaseAdminKey(env)) {
    await removeRetiredProfileAsset(oldPath);
  }
  return serializeProfile(updated);
}

/**
 * Purpose: Select a curated banner preset and retire any uploaded banner asset.
 * Inputs: Current user ID and allowlisted preset key.
 * Output: Updated profile with the preset selected.
 * Side effects: Clears the uploaded banner path and removes the old private object.
 * Failure behavior: Throws NOT_FOUND when the profile is missing.
 */
export async function setProfileBannerPreset(userId: string, presetKey: BannerPresetKey) {
  const current = await findProfileById(userId);
  if (!current) throw new AppError("NOT_FOUND", 404, "Profile not found.");
  const updated = await updateProfileAssets(userId, {
    bannerPath: null,
    bannerPresetKey: presetKey,
  });
  if (!updated) throw new AppError("NOT_FOUND", 404, "Profile not found.");
  if (current.bannerPath && getSupabaseAdminKey(getServerEnv())) {
    await removeRetiredProfileAsset(current.bannerPath);
  }
  return serializeProfile(updated);
}

/**
 * Purpose: Serialize a profile with controlled short-lived URLs for private assets.
 * Inputs: Persisted profile row.
 * Output: Profile DTO safe for browser delivery.
 * Side effects: Requests signed Supabase Storage URLs where configured.
 */
async function serializeProfile(
  profile: NonNullable<Awaited<ReturnType<typeof findProfileById>>>,
): Promise<ProfileDto> {
  const urls = await createProfileAssetUrlMap([profile.avatarPath, profile.bannerPath]);
  return {
    id: profile.id,
    email: profile.email,
    handle: profile.handle,
    displayName: profile.displayName,
    avatarPath: profileAssetUrl(profile.avatarPath, urls),
    bannerPath: profileAssetUrl(profile.bannerPath, urls),
    bannerPresetKey: profile.bannerPresetKey as BannerPresetKey | null,
    themePreference: profile.themePreference as ThemePreference,
    timeZone: profile.timeZone,
    notificationsEnabled: profile.notificationsEnabled,
    dailyReminderEnabled: profile.dailyReminderEnabled,
    dailyReminderTime: profile.dailyReminderTime,
    quietHoursStart: profile.quietHoursStart,
    quietHoursEnd: profile.quietHoursEnd,
  };
}
