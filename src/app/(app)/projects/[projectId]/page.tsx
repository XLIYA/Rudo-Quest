import { ProjectDetailScreen } from "@/features/projects/project-detail-screen";
import { uuidSchema } from "@/lib/validation/common";
import { shellUser } from "@/server/auth/shell-data";
import { getProject } from "@/server/services/project-service";
import { getWeekTasks } from "@/server/services/task-service";
import { getDateInTimeZone, getMondayWeekStart } from "@/lib/utils/dates";
import { parseISO } from "date-fns";

/**
 * Purpose: Render the authorized project header and seed the board query.
 * Inputs: Dynamic project ID and request session.
 * Output: Project screen with the viewer's project summary when available.
 * Side effects: Reads the visible project and its authorized tasks in one navigation.
 * Failure behavior: The protected layout verifies the session and the client handles unavailable data.
 */
export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const id = uuidSchema.safeParse((await params).projectId);
  const data = id.success ? await loadBoard(id.data).catch(() => undefined) : undefined;
  return <ProjectDetailScreen initial={data?.initial} board={data?.board} />;
}

async function loadBoard(projectId: string) {
  const user = await shellUser();
  const initial = await getProject(user.id, projectId, {
    includeMemberPreview: false,
  });
  const now = Date.now();
  const date = getDateInTimeZone(new Date(now), initial.timeZone);
  const weekStart = getMondayWeekStart(parseISO(date));
  const tasks = await getWeekTasks(user.id, weekStart, initial.id).catch(() => undefined);
  return { initial, board: tasks && { weekStart, tasks, now } };
}
