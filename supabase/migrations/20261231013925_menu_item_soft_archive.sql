alter table public.menu_items add column archived_at timestamptz;
alter table public.menu_items add constraint menu_items_archived_inactive check (archived_at is null or not active);
comment on column public.menu_items.archived_at is 'Permanent removal from sale menu (soft archive); keep order history and references.';
