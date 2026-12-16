-- Global permissions come from application_admins. Project membership records
-- only describe the local role, including any later change made by a manager.
create or replace function private.sync_project_administrators() returns trigger
language plpgsql security invoker set search_path = public, pg_temp as $sync$
begin
  if tg_table_name = 'projects' then
    insert into project_memberships(project_id, user_id, role)
      select new.id, user_id, 'MEMBER' from application_admins where user_id <> new.owner_id
      on conflict (project_id, user_id) do nothing;
  else
    insert into project_memberships(project_id, user_id, role)
      select id, new.user_id, 'MEMBER' from projects where owner_id <> new.user_id
      on conflict (project_id, user_id) do nothing;
  end if;
  return new;
end;
$sync$;

-- The previous trigger forced this role and prevented project-level edits.
update public.project_memberships m set role = 'MEMBER'
from public.application_admins a
where m.user_id = a.user_id and m.role = 'SENIOR_MANAGER';
