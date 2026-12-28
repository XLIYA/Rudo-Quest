-- Application grants are independent of project membership in both directions.
drop trigger if exists sync_admin_on_project on public.projects;
drop trigger if exists sync_admin_on_grant on public.application_admins;
drop function if exists private.sync_project_administrators();

-- A trigger insert shares the transaction timestamp of project creation or
-- the original grant backfill. Leave ambiguous and active memberships for review.
delete from public.project_memberships m
using public.application_admins a, public.projects p
where m.user_id = a.user_id and m.project_id = p.id
  and m.user_id <> p.owner_id and m.role = 'MEMBER'
  and m.joined_at = m.created_at
  and (m.created_at = p.created_at or m.created_at = (
    select applied_at from public.__app_migrations
    where id = '20261216090000_project_collaboration.sql'
  ))
  and not exists (
    select 1 from public.project_invitations i
    where i.project_id = m.project_id and i.invited_user_id = m.user_id
      and (i.status = 'ACCEPTED' or i.accepted_at is not null)
  )
  and not exists (
    select 1 from public.activity_events e
    where e.project_id = m.project_id and e.actor_id = m.user_id
  )
  and not exists (
    select 1 from public.tasks t
    where t.project_id = m.project_id
      and (t.created_by = m.user_id or t.assignee_id = m.user_id
           or m.user_id = any(t.additional_assignee_ids))
  );
