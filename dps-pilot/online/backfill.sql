insert into scorpion_pilot.online_queue(ref,published) select ref,published from scorpion_pilot.history where result in ('already','ok','duplicate') on conflict do nothing;
select cron.schedule('scorpion-growth-backfill','1 second',$job$
do $runner$
begin
update scorpion_pilot.online_queue h set result=case when r.status_code=200 and r.content like '%unchanged%' then 'duplicate' when r.status_code=200 and r.content like '%scores %' then 'ok' else coalesce(r.status_code::text,'failed')||':'||left(coalesce(r.content,r.error_msg,''),75) end from net._http_response r where h.request_id=r.id and h.result is null;
update scorpion_pilot.online_queue set requested=null,request_id=null,result=null where attempts<3 and (result like '546:%' or result like '502:%' or result like 'failed%');
if not exists(select from scorpion_pilot.online_queue where result is null and (attempts<3 or requested>now()-interval '60 seconds')) or now()>(select min(requested) from scorpion_pilot.online_queue)+interval '30 minutes' then
 perform cron.unschedule('scorpion-growth-backfill');
 return;
end if;
if (select count(*) from scorpion_pilot.online_queue where result is null and requested>now()-interval '60 seconds')<3 then
 update scorpion_pilot.online_queue h set request_id=scorpion_pilot.online(h.ref),requested=now(),attempts=attempts+1 where ref=(select ref from scorpion_pilot.online_queue where result is null and (request_id is null or requested<now()-interval '60 seconds') and attempts<3 order by attempts,published limit 1 for update skip locked);
end if;
end $runner$;
$job$) as id;