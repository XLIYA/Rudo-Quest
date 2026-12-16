-- Existing DONE rows already have completion timestamps and may have paid rewards.
alter table public.project_memberships
  drop constraint project_memberships_role,
  add constraint project_memberships_role check (role in ('OWNER','SENIOR_MANAGER','ADMIN','TECH_LEAD','MEMBER','VIEWER'));

alter table public.project_invitations
  drop constraint project_invitations_role,
  add constraint project_invitations_role check (role in ('SENIOR_MANAGER','ADMIN','TECH_LEAD','MEMBER','VIEWER'));

alter table public.tasks
  drop constraint tasks_status,
  drop constraint tasks_previous_status,
  add constraint tasks_status check (
    status in ('TODO','IN_PROGRESS','PENDING_REVIEW','DONE')
    or (status = 'COMPLETE' and project_id is not null)
  ) not valid,
  add constraint tasks_previous_status check (
    previous_status is null or previous_status in ('TODO','IN_PROGRESS','PENDING_REVIEW','COMPLETE')
  ) not valid;

alter table public.tasks validate constraint tasks_status;
alter table public.tasks validate constraint tasks_previous_status;
