-- Explicit, server-managed grants tied to verified profile IDs.
create table public.application_admins (
  user_id uuid primary key references public.profiles(id) on delete cascade
);
alter table public.application_admins enable row level security;
revoke all on public.application_admins from public, anon, authenticated;

create function private.sync_project_administrators() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_table_name = 'projects' then
    insert into project_memberships(project_id,user_id,role)
      select new.id,user_id,'SENIOR_MANAGER' from application_admins where user_id <> new.owner_id
      on conflict (project_id,user_id) do nothing;
  else
    insert into project_memberships(project_id,user_id,role)
      select id,new.user_id,'SENIOR_MANAGER' from projects where owner_id <> new.user_id
      on conflict (project_id,user_id) do update set role = 'SENIOR_MANAGER' where project_memberships.role <> 'OWNER';
  end if;
  return new;
end;
$$;
create trigger sync_admin_on_project after insert on public.projects
for each row execute function private.sync_project_administrators();
create trigger sync_admin_on_grant after insert on public.application_admins
for each row execute function private.sync_project_administrators();

alter table public.tasks add column additional_assignee_ids uuid[] not null default '{}',
  add constraint valid_additional_assignees check (cardinality(additional_assignee_ids)=0 or
  (project_id is not null and assignee_id is not null and not (assignee_id=any(additional_assignee_ids))));
create index tasks_additional_assignees_idx on public.tasks using gin(additional_assignee_ids);
create function private.validate_additional_assignees() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if cardinality(new.additional_assignee_ids)>0 then
    perform 1 from project_memberships where project_id=new.project_id and user_id=any(new.additional_assignee_ids) for key share;
    if (select count(*) from project_memberships where project_id=new.project_id and user_id=any(new.additional_assignee_ids)) <> cardinality(new.additional_assignee_ids) then
      raise exception 'Choose distinct project members' using errcode='23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger check_additional_assignees before insert or update of project_id,additional_assignee_ids on public.tasks
for each row execute function private.validate_additional_assignees();

alter table task_reward_entries drop constraint task_reward_entries_task_id_fkey,
  add constraint task_reward_entries_task_id_fkey foreign key(task_id) references tasks(id) on delete cascade;
alter table task_reward_adjustments drop constraint task_reward_adjustments_task_id_fkey,
  add constraint task_reward_adjustments_task_id_fkey foreign key(task_id) references task_reward_entries(task_id) on delete cascade;
