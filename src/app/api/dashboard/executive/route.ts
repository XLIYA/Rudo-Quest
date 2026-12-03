import type { NextRequest } from "next/server";
import { withApiHandler } from "@/server/api/handler";
import { apiSuccess } from "@/lib/api/response";
import { requireCurrentUser } from "@/server/auth/current-user";
import { activityFiltersSchema } from "@/lib/validation/dashboard";
import { getExecutiveDashboard } from "@/server/services/dashboard-service";
/** Purpose: Read the current manager's portfolio. Inputs: Optional project, member, event and date filters. Output: Authorized workload and activity envelope. Side effects: Reads dashboard data. */
export function GET(request: NextRequest) {
  return withApiHandler(request, async (requestId) => {
    const user = await requireCurrentUser();
    return apiSuccess(
      await getExecutiveDashboard(
        user.id,
        activityFiltersSchema.parse(Object.fromEntries(request.nextUrl.searchParams)),
      ),
      { requestId },
    );
  });
}
