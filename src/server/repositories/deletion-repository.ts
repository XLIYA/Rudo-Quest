import { sql } from "drizzle-orm";
import type { DbExecutor } from "@/lib/db/client";

/** Purpose: Remove a project or a versioned task and its checklist. Inputs: Locked project, optional task and version. Output: Storage paths or null on conflict. Side effects: Deletes dependent rows and reconciles remaining reward allocations. */
export async function deleteScope(
  tx: DbExecutor,
  projectId: string,
  task?: { id: string; version: number },
) {
  const selected = await tx.execute<{ id: string }>(
    sql`select id from tasks where project_id=${projectId} and ${task ? sql`(id=${task.id} and version=${task.version} or parent_task_id=${task.id})` : sql`true`} for update`,
  );
  if (task && !selected.rows.some((t) => t.id === task.id)) return null;
  const scope = task ? sql`(id=${task.id} or parent_task_id=${task.id})` : sql`true`;
  const targets = sql`select id from tasks where project_id=${projectId} and ${scope}`;
  const paths = await tx.execute<{ storage_path: string }>(
    sql`select storage_path from task_attachments where storage_path is not null and task_id in (${targets}) union select storage_path from task_attachment_uploads where task_id in (${targets})`,
  );
  if (task) {
    await tx.execute(
      sql`delete from tasks where id=${task.id} and project_id=${projectId}`,
    );
    const ids = sql`array[${sql.join(
      selected.rows.map((t) => sql`${t.id}::uuid`),
      sql`,`,
    )}]`;
    await tx.execute(
      sql`delete from task_rewards where project_id=${projectId} and task_ids <@ ${ids}`,
    );
    await tx.execute(sql`update task_rewards r set task_ids=array(select x from unnest(r.task_ids) x where not (x=any(${ids}))),
 amount_toman=case when per_task then amount_toman-(select coalesce(sum((r.allocations->>x::text)::bigint),0) from unnest(${ids}) x) else amount_toman end,
 allocations=allocations-(${ids})::text[],version=version+1 where project_id=${projectId} and task_ids && ${ids}`);
  } else await tx.execute(sql`delete from projects where id=${projectId}`);
  return paths.rows.map((p) => p.storage_path);
}
