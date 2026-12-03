import type { NextRequest } from "next/server";
import { activityFiltersSchema } from "@/lib/validation/dashboard";
import { apiSuccess } from "@/lib/api/response";

import { withApiHandler } from "@/server/api/handler";
import { requireCurrentUser } from "@/server/auth/current-user";
import { getActivity } from "@/server/services/dashboard-service";

/**
 * Purpose: Return cursor-paginated activity visible to the user.
 * Inputs: Optional cursor query.
 * Output: Activity event DTOs and optional next cursor.
 * Side effects: Reads activity rows.
 */
export async function GET(request: NextRequest) {
  return withApiHandler(request, async (requestId) => {
    const user = await requireCurrentUser();
    const query = activityFiltersSchema.parse(
      Object.fromEntries(request.nextUrl.searchParams),
    );
    const result = await getActivity(user.id, query);
    return apiSuccess(result, { requestId });
  });
}
