import { cache } from "react";
import { requireCurrentUser } from "./current-user";
import { getMyProfile } from "@/server/services/profile-service";

/** Purpose: Verify the viewer once per server render. Inputs: Request cookies. Output: Identity. Side effects: Reads auth session. */
export const shellUser = cache(requireCurrentUser);
/** Purpose: Share the profile between protected layout and content in the same request.
 * Inputs: Verified viewer ID. Output: Current profile. Side effects: Reads profile once.
 */
export const shellProfile = cache(getMyProfile);
