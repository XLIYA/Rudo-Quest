import type { NextRequest } from "next/server";
import { uuidSchema } from "@/lib/validation/common";
import { withApiHandler } from "@/server/api/handler";
import { apiSuccess } from "@/lib/api/response";
import { requireCurrentUser } from "@/server/auth/current-user";
import { getTaskRewardSummary } from "@/server/services/task-reward-service";
/** Purpose: Inspect a visible task reward. Inputs: Task ID. Output: Internal reward summary. Side effects: Reads authorized records. */
export function GET(request: NextRequest, ctx: { params: Promise<{ taskId: string }> }) {
  return withApiHandler(request, async (requestId) =>
    apiSuccess(
      await getTaskRewardSummary(
        (await requireCurrentUser()).id,
        uuidSchema.parse((await ctx.params).taskId),
      ),
      { requestId },
    ),
  );
}
