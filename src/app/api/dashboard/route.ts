import type { NextRequest } from "next/server";
import { apiSuccess } from "@/lib/api/response";
import { dashboardQuerySchema } from "@/lib/validation/dashboard";
import { withApiHandler } from "@/server/api/handler";
import { requireCurrentUser } from "@/server/auth/current-user";
import { getDashboard } from "@/server/services/dashboard-service";

/**
 * Purpose: Return server-side dashboard aggregates.
 * Inputs: Date bounds and optional heatmap-only view.
 * Output: Today, progress, heatmap, and project snapshot widgets.
 * Side effects: Reads aggregate repositories.
 */
export async function GET(request: NextRequest) {
  return withApiHandler(request, async (requestId) => {
    const user = await requireCurrentUser();
    const query = dashboardQuerySchema.parse(
      Object.fromEntries(request.nextUrl.searchParams),
    );
    return apiSuccess(await getDashboard(user.id, query.from, query.to, query.view), {
      requestId,
    });
  });
}
