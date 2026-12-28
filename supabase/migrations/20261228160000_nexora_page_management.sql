-- NEXORA page management and page-authored content
alter table public.nexora_pages
  add column if not exists allow_comments boolean not null default true,
  add column if not exists allow_reactions boolean not null default true,
  add column if not exists allow_sharing boolean not null default true;

create table if not exists public.nexora_page_admins (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.nexora_pages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  can_publish boolean not null default false,
  can_delete_posts boolean not null default false,
  can_reply_comments boolean not null default false,
  can_edit_page boolean not null default false,
  created_at timestamptz not null default now(),
  unique(page_id,user_id)
);
alter table public.nexora_page_admins enable row level security;

alter table public.posts add column if not exists page_id uuid references public.nexora_pages(id) on delete cascade;
create index if not exists posts_page_id_created_at_idx on public.posts(page_id,created_at desc) where page_id is not null;
alter table public.comments add column if not exists page_id uuid references public.nexora_pages(id) on delete set null;
create index if not exists comments_post_id_created_at_idx on public.comments(post_id,created_at);

create or replace function public.nexora_page_permission(p_page_id uuid,p_permission text)
returns boolean language sql stable security definer set search_path=''
as $$
 select auth.uid() is not null and exists (
   select 1 from public.nexora_pages p
   left join public.nexora_page_admins a on a.page_id=p.id and a.user_id=auth.uid()
   where p.id=p_page_id and (p.owner_id=auth.uid() or coalesce(
     case p_permission when 'publish' then a.can_publish
       when 'delete_posts' then a.can_delete_posts
       when 'reply_comments' then a.can_reply_comments
       when 'edit_page' then a.can_edit_page else false end,false))
 );
$$;

create or replace function public.nexora_page_is_visible(p_page_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$
 select exists(select 1 from public.nexora_pages p where p.id=p_page_id and
  (p.is_public=true or p.owner_id=auth.uid()
   or public.nexora_page_permission(p.id,'publish')
   or public.nexora_page_permission(p.id,'edit_page')
   or public.nexora_page_permission(p.id,'reply_comments')
   or public.nexora_page_permission(p.id,'delete_posts')));
$$;

create or replace function public.nexora_grant_page_admin(
 p_page_id uuid,p_user_id uuid,p_can_publish boolean default false,
 p_can_delete_posts boolean default false,p_can_reply_comments boolean default false,
 p_can_edit_page boolean default false
) returns uuid language plpgsql security definer set search_path='public','auth'
as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not exists(select 1 from public.nexora_pages where id=p_page_id and owner_id=auth.uid()) then
  raise exception 'Only the page owner can grant permissions'; end if;
 if p_user_id is null or p_user_id=auth.uid() then raise exception 'Choose another valid user'; end if;
 insert into public.nexora_page_admins(page_id,user_id,can_publish,can_delete_posts,can_reply_comments,can_edit_page)
 values(p_page_id,p_user_id,coalesce(p_can_publish,false),coalesce(p_can_delete_posts,false),coalesce(p_can_reply_comments,false),coalesce(p_can_edit_page,false))
 on conflict(page_id,user_id) do update set can_publish=excluded.can_publish,
 can_delete_posts=excluded.can_delete_posts,can_reply_comments=excluded.can_reply_comments,
 can_edit_page=excluded.can_edit_page returning id into v_id;
 return v_id;
end $$;

create or replace function public.nexora_revoke_page_admin(p_page_id uuid,p_user_id uuid)
returns boolean language plpgsql security definer set search_path='public','auth'
as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not exists(select 1 from public.nexora_pages where id=p_page_id and owner_id=auth.uid()) then
  raise exception 'Only the page owner can revoke permissions'; end if;
 delete from public.nexora_page_admins where page_id=p_page_id and user_id=p_user_id;
 return found;
end $$;

create or replace function public.nexora_prevent_page_owner_change()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.owner_id is distinct from old.owner_id then raise exception 'Page ownership cannot be changed'; end if;
 return new;
end $$;
drop trigger if exists nexora_pages_owner_immutable on public.nexora_pages;
create trigger nexora_pages_owner_immutable before update on public.nexora_pages
for each row execute function public.nexora_prevent_page_owner_change();

drop policy if exists "View public pages or own pages" on public.nexora_pages;
create policy "View public pages or own pages" on public.nexora_pages for select to authenticated
using (is_public=true or owner_id=auth.uid()
 or public.nexora_page_permission(id,'publish') or public.nexora_page_permission(id,'delete_posts')
 or public.nexora_page_permission(id,'reply_comments') or public.nexora_page_permission(id,'edit_page'));

drop policy if exists "Page admins view own assignments" on public.nexora_page_admins;
create policy "Page admins view own assignments" on public.nexora_page_admins for select to authenticated
using (user_id=auth.uid() or exists(select 1 from public.nexora_pages p where p.id=page_id and p.owner_id=auth.uid()));

drop policy if exists "Update own pages" on public.nexora_pages;
create policy "Update own pages" on public.nexora_pages for update to authenticated
using (owner_id=auth.uid() or public.nexora_page_permission(id,'edit_page'))
with check (owner_id=auth.uid() or public.nexora_page_permission(id,'edit_page'));

drop policy if exists "Create own posts" on public.posts;
create policy "Create own posts" on public.posts for insert to authenticated
with check (auth.uid()=user_id and (page_id is null or public.nexora_page_permission(page_id,'publish')));
drop policy if exists "Delete own posts" on public.posts;
create policy "Delete own posts" on public.posts for delete to authenticated
using (auth.uid()=user_id or (page_id is not null and public.nexora_page_permission(page_id,'delete_posts')));
drop policy if exists "Authenticated view posts" on public.posts;
create policy "Authenticated view posts" on public.posts for select to authenticated
using ((page_id is null and public.nexora_can_view_post(user_id,visibility))
 or (page_id is not null and public.nexora_page_is_visible(page_id)));

drop policy if exists "Create own comments" on public.comments;
create policy "Create own comments" on public.comments for insert to authenticated
with check (auth.uid()=user_id and exists(select 1 from public.posts p where p.id=post_id and (
 (page_id is null and public.nexora_can_view_post(p.user_id,p.visibility)
  and (p.page_id is null or exists(select 1 from public.nexora_pages pg where pg.id=p.page_id and pg.allow_comments=true))
  and (p.user_id=auth.uid() or p.interaction_permission='public'
   or (p.interaction_permission='friends' and public.nexora_are_friends(auth.uid(),p.user_id))))
 or (page_id is not null and p.page_id=page_id and public.nexora_page_permission(page_id,'reply_comments')))));

drop policy if exists "Create own likes" on public.likes;
create policy "Create own likes" on public.likes for insert to authenticated
with check (auth.uid()=user_id and exists(select 1 from public.posts p where p.id=post_id and
 ((p.page_id is null and public.nexora_can_view_post(p.user_id,p.visibility))
  or (p.page_id is not null and public.nexora_page_is_visible(p.page_id)
   and exists(select 1 from public.nexora_pages pg where pg.id=p.page_id and pg.allow_reactions=true)))));

revoke all on function public.nexora_grant_page_admin(uuid,uuid,boolean,boolean,boolean,boolean) from public;
revoke all on function public.nexora_revoke_page_admin(uuid,uuid) from public;
grant execute on function public.nexora_grant_page_admin(uuid,uuid,boolean,boolean,boolean,boolean) to authenticated;
grant execute on function public.nexora_revoke_page_admin(uuid,uuid) to authenticated;
