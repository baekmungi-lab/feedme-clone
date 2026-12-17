-- Articles a user saved from a conversion: a snapshot owned by one Auth user.
-- One row per (user, source URL); saving the same URL again replaces it.
create table public.saved_articles (
  id uuid not null primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  url text not null check (url ~ '^https?://'),
  title text not null,
  author text not null default '',
  markdown text not null,
  saved_at timestamptz not null default now(),
  unique (user_id, url)
);

-- The list reads one user's rows newest first.
create index saved_articles_user_saved_at_idx
  on public.saved_articles (user_id, saved_at desc);

alter table public.saved_articles enable row level security;

-- user_id is never writable from the client: it defaults to the caller.
-- url is in the update grant only because an upsert's DO UPDATE sets it to the
-- same value it matched on.
revoke all on public.saved_articles from anon, authenticated;
grant select, delete on public.saved_articles to authenticated;
grant insert (url, title, author, markdown) on public.saved_articles to authenticated;
grant update (url, title, author, markdown) on public.saved_articles to authenticated;

create policy "Users can view their own saved articles"
  on public.saved_articles for select
  to authenticated
  using ( (select auth.uid()) = user_id );

create policy "Users can save articles for themselves"
  on public.saved_articles for insert
  to authenticated
  with check ( (select auth.uid()) = user_id );

create policy "Users can update their own saved articles"
  on public.saved_articles for update
  to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

create policy "Users can delete their own saved articles"
  on public.saved_articles for delete
  to authenticated
  using ( (select auth.uid()) = user_id );

-- Saving again moves the article to the top: the database sets saved_at.
create function public.set_saved_article_saved_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.saved_at := now();
  return new;
end;
$$;

revoke execute on function public.set_saved_article_saved_at() from public, anon, authenticated;

create trigger on_saved_article_updated
  before update on public.saved_articles
  for each row execute procedure public.set_saved_article_saved_at();
