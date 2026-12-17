-- Sign-up is open, so cap what one saved article may store. Real articles are
-- far below these limits; a body over 1 MiB is rejected and the app reports
-- the save as failed.
alter table public.saved_articles
  add constraint saved_articles_markdown_size check (octet_length(markdown) <= 1048576),
  add constraint saved_articles_title_length check (char_length(title) <= 1000),
  add constraint saved_articles_author_length check (char_length(author) <= 500),
  add constraint saved_articles_url_length check (char_length(url) <= 2048);
