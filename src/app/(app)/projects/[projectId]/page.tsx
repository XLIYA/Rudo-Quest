import { ProjectDetailScreen } from "@/features/projects/project-detail-screen";
import { uuidSchema } from "@/lib/validation/common";
import { shellUser } from "@/server/auth/shell-data";
import { getProject } from "@/server/services/project-service";

/**
 * Purpose: Render the authorized project header and seed the board query.
 * Inputs: Dynamic project ID and request session.
 * Output: Project screen with the viewer's project summary when available.
 * Side effects: Reads project metadata through the membership-scoped service.
 * Failure behavior: The protected layout verifies the session and the client handles unavailable data.
 */
export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const id = uuidSchema.safeParse((await params).projectId);
  const initial = id.success
    ? await shellUser()
        .then((user) => getProject(user.id, id.data))
        .catch(() => undefined)
    : undefined;
  return <ProjectDetailScreen initial={initial} />;
}
