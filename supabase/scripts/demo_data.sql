-- OPTIONAL: fills ONE account with sample activity for a demo. TEST MODE only.
-- 1) Change the email below to your demo account's email. 2) Run once.
do $$
declare
  v_email text := 'you@example.com';   -- <<< change this
  v_uid uuid; v_p public.profiles; v_c public.currencies; r record;
  v_usd numeric; v_fee numeric; v_total numeric; i int := 0;
begin
  select id into v_uid from auth.users where email = v_email;
  if v_uid is null then raise exception 'No account with email %', v_email; end if;
  if exists (select 1 from public.transactions where user_id = v_uid) then
    raise exception 'This account already has activity. Use a fresh account.'; end if;
  select * into v_p from public.profiles where user_id = v_uid;
  select * into v_c from public.currencies where code = v_p.currency;
  insert into public.transactions (user_id, kind, service, amount_usd, created_at) values
    (v_uid, 'deposit', 'Test deposit', 100, now() - interval '12 days'),
    (v_uid, 'deposit', 'Test deposit', 100, now() - interval '5 days');
  update public.wallets set balance_usd = balance_usd + 200 where user_id = v_uid;
  for r in select name from public.services where country = v_p.country order by md5(id) limit 8 loop
    i := i + 1;
    v_usd := round(2 + i * 2.1, 2); v_fee := round(v_usd * 0.01, 2); v_total := v_usd + v_fee;
    insert into public.transactions (user_id, kind, service, recipient, amount_local, currency, amount_usd, fee_usd, rate, created_at)
    values (v_uid, 'payment', r.name, 'sample', round(v_usd * v_c.per_usd), v_c.code, v_total, v_fee, v_c.per_usd, now() - i * interval '19 hours');
    update public.wallets set balance_usd = balance_usd - v_total where user_id = v_uid;
  end loop;
end $$;
