import { readJson } from "@/server/api/handler";
import { createTaskRewardSchema } from "@/lib/validation/task-rewards";
import { createTaskReward } from "@/server/services/task-reward-service";
import { getVisibleTask } from "@/server/services/task-service";
import { AppError } from "@/lib/api/errors";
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

/** Purpose: Add a single task allocation. Inputs: Authenticated actor, task and contract. Output: Reward receipt. Side effects: Writes the authorized task reward. */
export function POST(request: NextRequest, ctx: { params: Promise<{ taskId: string }> }) {
  return withApiHandler(request, async (requestId) => {
    const user = await requireCurrentUser(),
      id = uuidSchema.parse((await ctx.params).taskId),
      task = await getVisibleTask(user.id, id);
    if (!task.projectId) throw new AppError("BAD_REQUEST", 400, "Select a project task.");
    return apiSuccess(
      await createTaskReward(
        user.id,
        task.projectId,
        createTaskRewardSchema.parse(await readJson(request)),
        id,
      ),
      { requestId },
    );
  });
}
