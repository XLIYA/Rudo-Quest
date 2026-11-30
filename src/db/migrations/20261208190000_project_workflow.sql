-- Scheduling and a user-entered deadline have independent meanings.
alter table tasks add column deadline_at timestamptz, add column position bigint not null default 0;
create index tasks_project_position_idx on tasks(project_id, status, position, created_at, id);
alter table task_rewards add column per_task boolean not null default false;
alter table task_rewards drop constraint task_rewards_count,
  add constraint task_rewards_count check (cardinality(task_ids) between 1 and 100);
create table task_reward_entries (
  task_id uuid primary key references tasks(id),
  reward_id uuid not null references task_rewards(id),
  amount_toman bigint not null check (amount_toman > 0),
  beneficiary_id uuid references profiles(id),
  approved_by uuid not null references profiles(id),
  earned_at timestamptz not null default now()
);
create index task_reward_entries_reward_idx on task_reward_entries(reward_id);
alter table task_reward_entries enable row level security;
revoke all on task_reward_entries from public, anon, authenticated;
create or replace function private.validate_task_integrity()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' and new.version <> old.version + 1 then
    raise exception 'Task version must increase by one';
  end if;

  if new.project_id is null then
    if new.assignee_id is distinct from new.created_by then
      raise exception 'Personal tasks must be assigned to their creator';
    end if;
  elsif new.assignee_id is not null and not exists (
    select 1
    from public.project_memberships pm
    where pm.project_id = new.project_id
      and pm.user_id = new.assignee_id
  ) then
    raise exception 'Project task assignee must be an active project member';
  end if;

  if new.status = 'DONE' then
    new.completed_at := coalesce(new.completed_at, now());
    if new.previous_status is null then
      if tg_op = 'UPDATE' and old.status <> 'DONE' then
        new.previous_status := old.status;
      else
        new.previous_status := 'TODO';
      end if;
    end if;
  else
    new.completed_at := null;
    if new.status <> 'PENDING_REVIEW' then
      new.previous_status := null;
    end if;
  end if;
  return new;
end;
$$;

