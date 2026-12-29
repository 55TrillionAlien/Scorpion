create table public.scorpion_dps_online (
 revision text primary key check(revision ~ '^[a-f0-9]{64}$'),
 generated_at timestamptz not null,
 collected_at timestamptz not null default now(),
 source_ref text not null,
 scores jsonb not null check(jsonb_typeof(scores)='array')
);
alter table public.scorpion_dps_online enable row level security;
revoke all on public.scorpion_dps_online from public,anon,authenticated,service_role;
grant select,insert on public.scorpion_dps_online to service_role;
grant select on public.scorpion_dps_online to anon,authenticated;
create policy online_read on public.scorpion_dps_online for select to anon,authenticated using (true);
create index scorpion_online_time on public.scorpion_dps_online(generated_at desc);
create view public.scorpion_dps_growth with(security_invoker=true) as
with flat as (
 select generated_at, s->>'name' as member, s->>'job' as job,(s->>'cp')::int cp,(s->>'damage60')::bigint damage,s->'stats' stats
 from public.scorpion_dps_online cross join lateral jsonb_array_elements(scores)s
)
select member,job,cp,damage,min(generated_at) as first_seen,max(generated_at) as last_seen,
 (array_agg(stats order by generated_at) filter(where stats->>'median' is not null))[1] as stats
from flat group by member,job,cp,damage;
revoke all on public.scorpion_dps_growth from public,anon,authenticated;
grant select on public.scorpion_dps_growth to anon,authenticated,service_role;
create function scorpion_pilot.online(ref text default 'main') returns bigint language plpgsql security invoker set search_path='' as $$
declare ticket text:=encode(extensions.gen_random_bytes(32),'hex');
begin
 delete from public.scorpion_dps_dispatch where expires_at<now();
 insert into public.scorpion_dps_dispatch values(encode(sha256(convert_to(ticket,'UTF8')),'hex'),now()+interval '2 minutes');
 return net.http_post(url:='https://PROJECT_REF.supabase.co/functions/v1/scorpion-dps-online',headers:=jsonb_build_object('Content-Type','application/json','x-ticket',ticket),body:=jsonb_build_object('ref',ref),timeout_milliseconds:=45000);
end $$;
revoke all on function scorpion_pilot.online(text) from public,anon,authenticated;

create table scorpion_pilot.online_queue (ref text primary key, published timestamptz not null, request_id bigint,requested timestamptz, attempts int not null default 0,result text);
revoke all on scorpion_pilot.online_queue from public,anon,authenticated;