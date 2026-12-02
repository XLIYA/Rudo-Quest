import type { NextRequest } from "next/server";
import { uuidSchema } from "@/lib/validation/common";
import { ledgerActionSchema } from "@/lib/validation/task-rewards";
import { withApiHandler, readJson } from "@/server/api/handler";
import { apiSuccess } from "@/lib/api/response";
import { requireCurrentUser } from "@/server/auth/current-user";
import {
  getProjectLedger,
  changeProjectLedger,
} from "@/server/services/task-reward-service";
type Context = { params: Promise<{ projectId: string }> };
/** Purpose: Read internal reward balances. Inputs: Project ID. Output: Ledger envelope. Side effects: Reads authorized records. */
export function GET(request: NextRequest, ctx: Context) {
  return withApiHandler(request, async (requestId) =>
    apiSuccess(
      await getProjectLedger(
        (await requireCurrentUser()).id,
        uuidSchema.parse((await ctx.params).projectId),
      ),
      { requestId },
    ),
  );
}
/** Purpose: Apply a budget change or correction. Inputs: Project and validated action. Output: Acknowledgement. Side effects: Commits the authorized ledger mutation. */
export function PATCH(request: NextRequest, ctx: Context) {
  return withApiHandler(request, async (requestId) =>
    apiSuccess(
      await changeProjectLedger(
        (await requireCurrentUser()).id,
        uuidSchema.parse((await ctx.params).projectId),
        ledgerActionSchema.parse(await readJson(request)),
      ),
      { requestId },
    ),
  );
}
