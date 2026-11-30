alter table public.project_memberships
  drop constraint project_memberships_role,
  add constraint project_memberships_role check (role in ('OWNER','SENIOR_MANAGER','ADMIN','MEMBER','VIEWER'));

alter table public.project_invitations
  drop constraint project_invitations_role,
  add constraint project_invitations_role check (role in ('SENIOR_MANAGER','ADMIN','MEMBER','VIEWER'));
