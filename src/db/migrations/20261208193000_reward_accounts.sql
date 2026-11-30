alter table projects add column budget_toman bigint check (budget_toman between 0 and 9007199254740991);
alter table task_rewards add column allocations jsonb;
create table task_reward_adjustments (
  id uuid primary key,
  task_id uuid not null references task_reward_entries(task_id),
  actor_id uuid not null references profiles(id),
  delta_toman bigint not null check (delta_toman <> 0),
  reason text not null check (length(reason) between 1 and 500),
  created_at timestamptz not null default now()
);
create index task_reward_adjustments_task_idx on task_reward_adjustments(task_id);
alter table task_reward_adjustments enable row level security;
revoke all on task_reward_adjustments from public, anon, authenticated;
