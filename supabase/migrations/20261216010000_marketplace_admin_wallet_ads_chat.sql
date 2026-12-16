-- Mercado Kwanza: sponsored placements, wallet operations, moderation and messaging.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, anon;

alter table public.profiles add column if not exists listing_bonus_slots integer not null default 0 check (listing_bonus_slots >= 0);

create table if not exists public.sponsored_ads (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text not null default '',
  image_url text not null,
  target_url text,
  placement text not null default 'top' check (placement='top'),
  priority integer not null default 0,
  is_active boolean not null default true,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
alter table public.sponsored_ads enable row level security;

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  participant_one uuid not null references public.profiles(id) on delete cascade,
  participant_two uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (participant_one <> participant_two),
  unique (participant_one, participant_two)
);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.admin_roles a where a.user_id=(select auth.uid()) and a.role='admin'); $$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to authenticated, anon;

create or replace function public.is_current_user_admin()
returns boolean language sql stable security invoker set search_path=''
as $$ select private.is_admin(); $$;
revoke all on function public.is_current_user_admin() from public;
grant execute on function public.is_current_user_admin() to authenticated;

create or replace function private.request_credit_topup(p_amount_kz bigint)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sessão.'; end if;
  if p_amount_kz < 30 or p_amount_kz > 10000000 then raise exception 'Valor inválido.'; end if;
  insert into public.credit_topup_requests(user_id,amount_kz,status)
  values(auth.uid(),p_amount_kz,'pending') returning id into v_id;
  return v_id;
end; $$;
create or replace function public.request_credit_topup(p_amount_kz bigint)
returns uuid language sql security invoker set search_path=''
as $$ select private.request_credit_topup(p_amount_kz); $$;
revoke all on function private.request_credit_topup(bigint) from public;
grant execute on function private.request_credit_topup(bigint) to authenticated;
revoke all on function public.request_credit_topup(bigint) from public;
grant execute on function public.request_credit_topup(bigint) to authenticated;

create or replace function private.admin_set_topup_instructions(p_request_id uuid,p_instructions text)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if not private.is_admin() then raise exception 'Acesso administrativo necessário.'; end if;
  if length(trim(coalesce(p_instructions,'')))<3 then raise exception 'Instruções inválidas.'; end if;
  update public.credit_topup_requests set payment_instructions=trim(p_instructions),status='instructions_sent',updated_at=now()
  where id=p_request_id and status in ('pending','instructions_sent');
  if not found then raise exception 'Pedido não encontrado ou já processado.'; end if;
end; $$;
create or replace function public.admin_set_topup_instructions(p_request_id uuid,p_instructions text)
returns void language sql security invoker set search_path=''
as $$ select private.admin_set_topup_instructions(p_request_id,p_instructions); $$;
revoke all on function private.admin_set_topup_instructions(uuid,text) from public;
grant execute on function private.admin_set_topup_instructions(uuid,text) to authenticated;
revoke all on function public.admin_set_topup_instructions(uuid,text) from public;
grant execute on function public.admin_set_topup_instructions(uuid,text) to authenticated;

create or replace function private.admin_review_topup(p_request_id uuid,p_approve boolean,p_note text default null)
returns void language plpgsql security definer set search_path=''
as $$
declare v public.credit_topup_requests%rowtype; v_credits numeric;
begin
  if not private.is_admin() then raise exception 'Acesso administrativo necessário.'; end if;
  select * into v from public.credit_topup_requests where id=p_request_id for update;
  if not found or v.status not in ('pending','instructions_sent') then raise exception 'Pedido não disponível.'; end if;
  if p_approve then
    v_credits:=v.amount_kz::numeric/30;
    insert into public.wallets(user_id,balance_credits) values(v.user_id,v_credits)
    on conflict(user_id) do update set balance_credits=public.wallets.balance_credits+excluded.balance_credits,updated_at=now();
    insert into public.credit_transactions(user_id,type,amount_credits,amount_kz,reference_id,description,created_by)
    values(v.user_id,'topup',v_credits,v.amount_kz,v.id,'Carregamento aprovado',(select auth.uid()));
    update public.credit_topup_requests set status='approved',admin_note=p_note,approved_by=(select auth.uid()),approved_at=now(),updated_at=now() where id=v.id;
    insert into public.notifications(user_id,title,message) values(v.user_id,'Créditos adicionados',v_credits::text||' créditos adicionados à carteira.');
  else
    update public.credit_topup_requests set status='rejected',admin_note=p_note,approved_by=(select auth.uid()),approved_at=now(),updated_at=now() where id=v.id;
    insert into public.notifications(user_id,title,message) values(v.user_id,'Pedido rejeitado',coalesce(p_note,'Contacta a administração.'));
  end if;
end; $$;
create or replace function public.admin_review_topup(p_request_id uuid,p_approve boolean,p_note text default null)
returns void language sql security invoker set search_path=''
as $$ select private.admin_review_topup(p_request_id,p_approve,p_note); $$;
revoke all on function private.admin_review_topup(uuid,boolean,text) from public;
grant execute on function private.admin_review_topup(uuid,boolean,text) to authenticated;
revoke all on function public.admin_review_topup(uuid,boolean,text) from public;
grant execute on function public.admin_review_topup(uuid,boolean,text) to authenticated;

create or replace function private.purchase_blue_badge()
returns void language plpgsql security definer set search_path=''
as $$
declare v_type text; v_price bigint; v_cost numeric; v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Inicia sessão.'; end if;
  select account_type::text into v_type from public.profiles where id=v_user;
  v_price:=case when v_type='store' then 2500 else 1000 end;
  v_cost:=v_price::numeric/30;
  perform 1 from public.wallets where user_id=v_user for update;
  if coalesce((select balance_credits from public.wallets where user_id=v_user),0)<v_cost then raise exception 'Saldo insuficiente. Precisas de % créditos.',v_cost; end if;
  update public.wallets set balance_credits=balance_credits-v_cost,updated_at=now() where user_id=v_user;
  insert into public.credit_transactions(user_id,type,amount_credits,amount_kz,description)
  values(v_user,'blue_badge',-v_cost,v_price,'Selo Azul por 30 dias');
  update public.blue_badges set expires_at=now()+interval '30 days',price_kz=v_price,starts_at=now(),verification_status='verified'
  where user_id=v_user and verification_status='verified' and expires_at>now();
  if not found then insert into public.blue_badges(user_id,price_kz,starts_at,expires_at,verification_status)
    values(v_user,v_price,now(),now()+interval '30 days','verified'); end if;
  insert into public.notifications(user_id,title,message) values(v_user,'Selo Azul activado','O Selo Azul está activo por 30 dias.');
end; $$;
create or replace function public.purchase_blue_badge()
returns void language sql security invoker set search_path=''
as $$ select private.purchase_blue_badge(); $$;
revoke all on function private.purchase_blue_badge() from public;
grant execute on function private.purchase_blue_badge() to authenticated;
revoke all on function public.purchase_blue_badge() from public;
grant execute on function public.purchase_blue_badge() to authenticated;

create or replace function private.purchase_listing_package()
returns void language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Inicia sessão.'; end if;
  perform 1 from public.wallets where user_id=v_user for update;
  if coalesce((select balance_credits from public.wallets where user_id=v_user),0)<5 then raise exception 'Precisas de 5 créditos.'; end if;
  update public.wallets set balance_credits=balance_credits-5,updated_at=now() where user_id=v_user;
  update public.profiles set listing_bonus_slots=listing_bonus_slots+2 where id=v_user;
  insert into public.credit_transactions(user_id,type,amount_credits,amount_kz,description)
  values(v_user,'listing_package',-5,150,'Pacote de 2 publicações');
  insert into public.notifications(user_id,title,message) values(v_user,'Pacote activado','Recebeste 2 publicações adicionais.');
end; $$;
create or replace function public.purchase_listing_package()
returns void language sql security invoker set search_path=''
as $$ select private.purchase_listing_package(); $$;
revoke all on function private.purchase_listing_package() from public;
grant execute on function private.purchase_listing_package() to authenticated;
revoke all on function public.purchase_listing_package() from public;
grant execute on function public.purchase_listing_package() to authenticated;

create or replace function private.admin_save_sponsored_ad(p_id uuid,p_title text,p_subtitle text,p_image_url text,p_target_url text,p_priority integer,p_starts_at timestamptz,p_ends_at timestamptz,p_is_active boolean)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid;
begin
  if not private.is_admin() then raise exception 'Acesso administrativo necessário.'; end if;
  if length(trim(coalesce(p_title,'')))<3 or length(trim(coalesce(p_image_url,'')))<8 then raise exception 'Título e imagem são obrigatórios.'; end if;
  if p_id is null then
    insert into public.sponsored_ads(title,subtitle,image_url,target_url,priority,starts_at,ends_at,is_active,created_by)
    values(trim(p_title),coalesce(p_subtitle,''),trim(p_image_url),nullif(trim(coalesce(p_target_url,'')),''),coalesce(p_priority,0),coalesce(p_starts_at,now()),p_ends_at,coalesce(p_is_active,true),(select auth.uid()))
    returning id into v_id;
  else
    update public.sponsored_ads set title=trim(p_title),subtitle=coalesce(p_subtitle,''),image_url=trim(p_image_url),
      target_url=nullif(trim(coalesce(p_target_url,'')),''),priority=coalesce(p_priority,0),starts_at=coalesce(p_starts_at,now()),
      ends_at=p_ends_at,is_active=coalesce(p_is_active,true),updated_at=now() where id=p_id returning id into v_id;
    if v_id is null then raise exception 'Anúncio não encontrado.'; end if;
  end if;
  return v_id;
end; $$;
create or replace function public.admin_save_sponsored_ad(p_id uuid,p_title text,p_subtitle text,p_image_url text,p_target_url text,p_priority integer,p_starts_at timestamptz,p_ends_at timestamptz,p_is_active boolean)
returns uuid language sql security invoker set search_path=''
as $$ select private.admin_save_sponsored_ad(p_id,p_title,p_subtitle,p_image_url,p_target_url,p_priority,p_starts_at,p_ends_at,p_is_active); $$;
revoke all on function private.admin_save_sponsored_ad(uuid,text,text,text,text,integer,timestamptz,timestamptz,boolean) from public;
grant execute on function private.admin_save_sponsored_ad(uuid,text,text,text,text,integer,timestamptz,timestamptz,boolean) to authenticated;
revoke all on function public.admin_save_sponsored_ad(uuid,text,text,text,text,integer,timestamptz,timestamptz,boolean) from public;
grant execute on function public.admin_save_sponsored_ad(uuid,text,text,text,text,integer,timestamptz,timestamptz,boolean) to authenticated;

create or replace function private.admin_set_user_suspension(p_user_id uuid,p_suspended boolean)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if not private.is_admin() then raise exception 'Acesso administrativo necessário.'; end if;
  update public.profiles set is_suspended=p_suspended where id=p_user_id;
  if not found then raise exception 'Utilizador não encontrado.'; end if;
  insert into public.notifications(user_id,title,message) values(p_user_id,case when p_suspended then 'Conta suspensa' else 'Conta reactivada' end,case when p_suspended then 'A conta foi suspensa pela administração.' else 'A conta foi reactivada.' end);
end; $$;
create or replace function public.admin_set_user_suspension(p_user_id uuid,p_suspended boolean)
returns void language sql security invoker set search_path=''
as $$ select private.admin_set_user_suspension(p_user_id,p_suspended); $$;
revoke all on function private.admin_set_user_suspension(uuid,boolean) from public;
grant execute on function private.admin_set_user_suspension(uuid,boolean) to authenticated;
revoke all on function public.admin_set_user_suspension(uuid,boolean) from public;
grant execute on function public.admin_set_user_suspension(uuid,boolean) to authenticated;

create or replace function private.guard_profile_privileged_fields()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if auth.uid() is not null and not private.is_admin() then
    new.is_suspended:=old.is_suspended;
    new.free_listing_used:=old.free_listing_used;
    new.listing_bonus_slots:=old.listing_bonus_slots;
  end if;
  return new;
end; $$;
drop trigger if exists guard_profile_privileged_fields on public.profiles;
create trigger guard_profile_privileged_fields before update on public.profiles for each row execute function private.guard_profile_privileged_fields();
revoke all on function private.guard_profile_privileged_fields() from public;

create or replace function private.consume_listing_slot()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v public.profiles%rowtype;
begin
  if private.is_admin() then return new; end if;
  select * into v from public.profiles where id=new.seller_id for update;
  if not found then raise exception 'Perfil não encontrado.'; end if;
  if v.is_suspended then raise exception 'A conta está suspensa.'; end if;
  if not v.free_listing_used then update public.profiles set free_listing_used=true where id=new.seller_id;
  elsif v.listing_bonus_slots>0 then update public.profiles set listing_bonus_slots=listing_bonus_slots-1 where id=new.seller_id;
  else raise exception 'Sem publicações disponíveis. Compra o pacote de 2 publicações.'; end if;
  new.status:='pending_review'; return new;
end; $$;
drop trigger if exists consume_listing_slot on public.listings;
create trigger consume_listing_slot before insert on public.listings for each row execute function private.consume_listing_slot();
revoke all on function private.consume_listing_slot() from public;

create or replace function private.guard_listing_status()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if auth.uid() is not null and not private.is_admin() and new.status is distinct from old.status and new.status not in ('sold','archived') then new.status:=old.status; end if;
  return new;
end; $$;
drop trigger if exists guard_listing_status on public.listings;
create trigger guard_listing_status before update on public.listings for each row execute function private.guard_listing_status();
revoke all on function private.guard_listing_status() from public;

-- Public profile API never exposes private email/phone columns.
revoke select on public.profiles from anon,authenticated;
grant select (id,account_type,username,display_name,store_name,avatar_url,cover_url,bio,province,whatsapp,free_listing_used,listing_bonus_slots,is_suspended,created_at,updated_at) on public.profiles to anon,authenticated;
revoke update on public.profiles from authenticated;
grant update (username,display_name,store_name,avatar_url,cover_url,bio,province,whatsapp) on public.profiles to authenticated;
drop policy if exists "Users create own topup requests" on public.credit_topup_requests;
revoke insert,update,delete on public.credit_topup_requests from authenticated;
revoke insert,update,delete on public.credit_transactions from authenticated;
revoke insert,update,delete on public.wallets from authenticated;
revoke insert,update,delete on public.blue_badges from authenticated;
revoke update on public.notifications from authenticated;
grant update (is_read) on public.notifications to authenticated;

-- Admin functions are only callable by authenticated users and verify admin_roles internally.
grant select on public.sponsored_ads to anon,authenticated;
grant select,insert on public.conversations to authenticated;
grant select,insert on public.messages to authenticated;

drop policy if exists "Read eligible badges" on public.blue_badges;
drop policy if exists "Public can read verified active badges" on public.blue_badges;
drop policy if exists "Users read own badges" on public.blue_badges;
drop policy if exists "Admins read all badges" on public.blue_badges;
create policy "Read eligible badges" on public.blue_badges for select to anon,authenticated using ((verification_status='verified' and expires_at>now()) or user_id=(select auth.uid()) or private.is_admin());
drop policy if exists "Read own or admin topup requests" on public.credit_topup_requests;
drop policy if exists "Users read own topup requests" on public.credit_topup_requests;
drop policy if exists "Admins read topup requests" on public.credit_topup_requests;
create policy "Read own or admin topup requests" on public.credit_topup_requests for select to authenticated using (user_id=(select auth.uid()) or private.is_admin());
drop policy if exists "Read own or admin credit transactions" on public.credit_transactions;
drop policy if exists "Users read own credit transactions" on public.credit_transactions;
drop policy if exists "Admins read all credit transactions" on public.credit_transactions;
create policy "Read own or admin credit transactions" on public.credit_transactions for select to authenticated using (user_id=(select auth.uid()) or private.is_admin());
drop policy if exists "Read public profile fields" on public.profiles;
drop policy if exists "Public can read profiles" on public.profiles;
drop policy if exists "Admins read all profiles" on public.profiles;
create policy "Read public profile fields" on public.profiles for select to anon,authenticated using (true);
drop policy if exists "Read active own or admin listings" on public.listings;
drop policy if exists "Public can read active listings" on public.listings;
drop policy if exists "Sellers can read own listings" on public.listings;
drop policy if exists "Admins read all listings" on public.listings;
create policy "Read active own or admin listings" on public.listings for select to anon,authenticated using (status='active' or seller_id=(select auth.uid()) or private.is_admin());
drop policy if exists "Sellers or admins update listings" on public.listings;
drop policy if exists "Sellers can update own listings" on public.listings;
drop policy if exists "Admins update listings" on public.listings;
create policy "Sellers or admins update listings" on public.listings for update to authenticated using (seller_id=(select auth.uid()) or private.is_admin()) with check (seller_id=(select auth.uid()) or private.is_admin());
drop policy if exists "Read own or admin reports" on public.reports;
drop policy if exists "Users read own reports" on public.reports;
drop policy if exists "Admins read reports" on public.reports;
create policy "Read own or admin reports" on public.reports for select to authenticated using (reporter_id=(select auth.uid()) or private.is_admin());
drop policy if exists "Read active or admin sponsored ads" on public.sponsored_ads;
drop policy if exists "Public can read active sponsored ads" on public.sponsored_ads;
drop policy if exists "Admins read sponsored ads" on public.sponsored_ads;
create policy "Read active or admin sponsored ads" on public.sponsored_ads for select to anon,authenticated using ((is_active and starts_at<=now() and (ends_at is null or ends_at>now())) or private.is_admin());
drop policy if exists "Read active or own listing images" on public.listing_images;
drop policy if exists "Images of active listings are public" on public.listing_images;
drop policy if exists "Sellers manage own listing images" on public.listing_images;
create policy "Read active or own listing images" on public.listing_images for select to anon,authenticated using (exists(select 1 from public.listings l where l.id=listing_id and (l.status='active' or l.seller_id=(select auth.uid()) or private.is_admin())));
create policy "Sellers insert own listing images" on public.listing_images for insert to authenticated with check (exists(select 1 from public.listings l where l.id=listing_id and l.seller_id=(select auth.uid())));
create policy "Sellers update own listing images" on public.listing_images for update to authenticated using (exists(select 1 from public.listings l where l.id=listing_id and l.seller_id=(select auth.uid()))) with check (exists(select 1 from public.listings l where l.id=listing_id and l.seller_id=(select auth.uid())));
create policy "Sellers delete own listing images" on public.listing_images for delete to authenticated using (exists(select 1 from public.listings l where l.id=listing_id and l.seller_id=(select auth.uid())));
drop policy if exists "Conversation participants can read" on public.conversations;
create policy "Conversation participants can read" on public.conversations for select to authenticated using ((select auth.uid()) in (participant_one,participant_two));
drop policy if exists "Users can create own conversations" on public.conversations;
create policy "Users can create own conversations" on public.conversations for insert to authenticated with check ((select auth.uid()) in (participant_one,participant_two));
drop policy if exists "Conversation participants read messages" on public.messages;
create policy "Conversation participants read messages" on public.messages for select to authenticated using (exists(select 1 from public.conversations c where c.id=conversation_id and (select auth.uid()) in (c.participant_one,c.participant_two)));
drop policy if exists "Participants send messages as themselves" on public.messages;
create policy "Participants send messages as themselves" on public.messages for insert to authenticated with check (sender_id=(select auth.uid()) and exists(select 1 from public.conversations c where c.id=conversation_id and (select auth.uid()) in (c.participant_one,c.participant_two)));

-- Private media bucket is public for product display; write access is scoped to the owner's UUID folder.
drop policy if exists "Users upload own marketplace media" on storage.objects;
create policy "Users upload own marketplace media" on storage.objects for insert to authenticated with check (bucket_id='marketplace-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users update own marketplace media" on storage.objects;
create policy "Users update own marketplace media" on storage.objects for update to authenticated using (bucket_id='marketplace-media' and (storage.foldername(name))[1]=(select auth.uid())::text) with check (bucket_id='marketplace-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users delete own marketplace media" on storage.objects;
create policy "Users delete own marketplace media" on storage.objects for delete to authenticated using (bucket_id='marketplace-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
