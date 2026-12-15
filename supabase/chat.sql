-- Global chat storage (src/lib/chat.ts). Safe to run more than once.
-- Only the server's secret key can touch this table: RLS is on with no policies,
-- so the public (anon/publishable) key can neither read nor write it.
create table if not exists public.chat_messages (
  id uuid primary key,
  name text not null,
  text text not null,
  ts bigint not null,
  share jsonb
);
create index if not exists chat_messages_ts_idx on public.chat_messages (ts desc);

alter table public.chat_messages enable row level security;
revoke all on public.chat_messages from anon, authenticated;
grant select, insert, delete on public.chat_messages to service_role;

-- Keep only the newest 100 messages.
create or replace function public.trim_chat_messages() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.chat_messages
  where ts < (select ts from public.chat_messages order by ts desc offset 99 limit 1);
  return null;
end $$;

drop trigger if exists trim_chat_messages on public.chat_messages;
create trigger trim_chat_messages after insert on public.chat_messages
  for each statement execute function public.trim_chat_messages();
