-- Fix page comment identity checks and restrict page helper RPCs.
drop policy if exists "Create own comments" on public.comments;
create policy "Create own comments" on public.comments
for insert to authenticated
with check (
  auth.uid() = user_id
  and exists (
    select 1
    from public.posts p
    where p.id = comments.post_id
      and (
        (
          p.page_id is null
          and comments.page_id is null
          and public.nexora_can_view_post(p.user_id, p.visibility)
          and (
            p.user_id = auth.uid()
            or p.interaction_permission = 'public'
            or (
              p.interaction_permission = 'friends'
              and public.nexora_are_friends(auth.uid(), p.user_id)
            )
          )
        )
        or
        (
          p.page_id is not null
          and public.nexora_page_is_visible(p.page_id)
          and exists (
            select 1
            from public.nexora_pages pg
            where pg.id = p.page_id
              and pg.allow_comments = true
          )
          and (
            comments.page_id is null
            or (
              comments.page_id = p.page_id
              and public.nexora_page_permission(p.page_id, 'reply_comments')
            )
          )
        )
      )
  )
);

revoke all on function public.nexora_page_permission(uuid,text) from public, anon;
revoke all on function public.nexora_page_is_visible(uuid) from public, anon;
grant execute on function public.nexora_page_permission(uuid,text) to authenticated;
grant execute on function public.nexora_page_is_visible(uuid) to authenticated;
