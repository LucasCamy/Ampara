-- Ampara · schema Supabase (PostgreSQL) com RLS
-- Espelha src/domain/types.ts. Colunas em snake_case (o adaptador converte camelCase).
-- IDs gerados no cliente (UUID) tornam o upsert do outbox idempotente.
-- Idempotente: pode rodar de novo (SQL Editor do Supabase ou `docker compose up`, que aplica sozinho).

create table if not exists couples (
  id text primary key,
  mode text not null default 'COUPLE' check (mode in ('SOLO', 'COUPLE')),
  solo_owner_id text check (solo_owner_id in ('A', 'B')),
  invite_code text unique not null,
  paired_at timestamptz not null default now(),
  split_mode text not null check (split_mode in ('50_50', 'PROPORTIONAL')),
  ratio_a_bps integer not null default 5000 check (ratio_a_bps between 0 and 10000)
);

create table if not exists couple_members (
  couple_id text not null references couples (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  partner_id text not null check (partner_id in ('A', 'B')),
  revoked_at timestamptz,
  primary key (couple_id, partner_id)
);
-- Um vínculo revogado continua reservando a autoria histórica do slot, mas não impede um espaço novo.
alter table couple_members add column if not exists revoked_at timestamptz;
alter table couple_members drop constraint if exists couple_members_user_id_key;
create unique index if not exists idx_couple_members_active_user on couple_members (user_id) where revoked_at is null;

create table if not exists profiles (
  id text not null check (id in ('A', 'B')),
  couple_id text not null references couples (id) on delete cascade,
  display_name text not null,
  pronoun text not null check (pronoun in ('ele', 'ela')),
  energy text not null check (energy in ('FULL', 'MEDIUM', 'OVERLOAD')),
  energy_updated_at timestamptz,
  share_personal_finances boolean not null default false,
  monthly_budget_cents integer,
  enabled_modules jsonb,
  updated_at timestamptz not null default now(),
  primary key (couple_id, id)
);

create table if not exists tasks (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  created_by text not null,
  assigned_to text,
  title text not null,
  effort text not null check (effort in ('QUICK_5M', 'FOCUS')),
  status text not null check (status in ('PENDING', 'DONE', 'ARCHIVED')),
  due_date date,
  due_time text,
  visible_to_partner boolean not null default true,
  sent_by text,
  completed_at timestamptz,
  completed_by text,
  source_medication_id uuid,
  steps jsonb not null default '[]'::jsonb,
  postpone_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_tasks_couple_date_status on tasks (couple_id, due_date, status);

create table if not exists events (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  title text not null,
  date date not null,
  start text not null,
  "end" text not null,
  kind text not null check (kind in ('COUPLE', 'HEALTH', 'PERSONAL')),
  owner_id text,
  updated_at timestamptz not null default now()
);
-- Local e observação (ADR-0014). Padrão vazio: registros e apps antigos continuam valendo.
alter table events add column if not exists location text not null default '' check (char_length(location) <= 200);
alter table events add column if not exists notes text not null default '' check (char_length(notes) <= 1000);

create table if not exists medications (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  kind text not null check (kind in ('MED', 'ROUTINE')),
  owner_id text,
  name text not null,
  dosage text not null,
  times jsonb not null,
  weekdays jsonb not null default '[]',
  stock_count integer,
  low_stock_threshold integer not null default 5,
  notify_partner_on_delay boolean not null default false,
  delay_minutes_threshold integer not null default 30,
  updated_at timestamptz not null default now()
);

create table if not exists medication_logs (
  id text primary key, -- medicationId@date@time: confirmar duas vezes não duplica
  couple_id text not null references couples (id) on delete cascade,
  medication_id uuid not null references medications (id) on delete cascade,
  scheduled_date date not null,
  scheduled_time text not null,
  status text not null check (status in ('PENDING', 'SNOOZED_WATER', 'TAKEN', 'SKIPPED')),
  taken_at timestamptz,
  confirmed_by text,
  snooze_count integer not null default 0,
  snooze_until timestamptz,
  skip_reason text,
  updated_at timestamptz not null default now()
);
create index if not exists idx_med_logs_date_status on medication_logs (scheduled_date, status);

create table if not exists transactions (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  created_by text not null,
  paid_by text not null,
  scope text not null check (scope in ('PERSONAL', 'COUPLE')),
  is_secret_gift boolean not null default false,
  type text not null check (type in ('EXPENSE', 'INCOME', 'SETTLEMENT')),
  status text not null check (status in ('PREDICTED_DASHED', 'CONFIRMED_SOLID')),
  amount_cents bigint not null check (amount_cents >= 0),
  category text not null,
  description text not null,
  split_rule text,
  partner_a_share_cents bigint not null default 0,
  partner_b_share_cents bigint not null default 0,
  competence_date date not null,
  updated_at timestamptz not null default now(),
  check (scope = 'PERSONAL' or partner_a_share_cents + partner_b_share_cents = amount_cents or type = 'SETTLEMENT')
);
create index if not exists idx_tx_couple_competence_scope on transactions (couple_id, competence_date, scope);

create table if not exists help_requests (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  requester_id text not null,
  target_task_id uuid,
  situation text not null,
  help_type text not null check (help_type in ('TAKE_OVER', 'BODY_DOUBLING', 'REMIND_ME')),
  urgency text not null check (urgency in ('NOW', 'TODAY', 'THIS_WEEK')),
  status text not null check (status in ('OPEN', 'ACCEPTED', 'RESOLVED')),
  response text,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists nudges (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  "from" text not null,
  "to" text not null,
  medication_log_id text not null,
  message text not null,
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Helpers de identidade
create or replace function my_couple_id() returns text language sql stable security definer set search_path = public as $$
  select couple_id from couple_members where user_id = auth.uid() and revoked_at is null
$$;
create or replace function my_partner_id() returns text language sql stable security definer set search_path = public as $$
  select partner_id from couple_members where user_id = auth.uid() and revoked_at is null
$$;
-- A pessoa já entrou alguma vez? Um vínculo revogado não reabre a edição do perfil nem a aba pessoal dela.
create or replace function partner_joined(p_couple_id text, p_partner_id text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from couple_members where couple_id = p_couple_id and partner_id = p_partner_id)
$$;

-- RLS: tudo restrito ao próprio casal
do $$
declare t text;
begin
  foreach t in array array['couples','profiles','tasks','events','medications','medication_logs','help_requests','nudges','transactions'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;


-- Espaço: os dois leem e ajustam a divisão; ninguém apaga pela API (o cascade levaria os dados dos dois).
-- Criar é pela RPC create_couple; couples_insert existe só porque o app sobe o espaço por upsert (ON CONFLICT
-- DO UPDATE também passa pelo with check do insert). Como o vínculo exige a linha, ela sempre já existe.
drop policy if exists couple_rw on couples;
drop policy if exists couples_read on couples;
drop policy if exists couples_insert on couples;
drop policy if exists couples_update on couples;
create policy couples_read on couples for select using (id = my_couple_id());
create policy couples_insert on couples for insert with check (id = my_couple_id());
create policy couples_update on couples for update using (id = my_couple_id()) with check (id = my_couple_id());
-- Perfis: o par lê, mas cada pessoa só altera o próprio (share_personal_finances libera tx_read, então
-- o par não pode abrir a aba pessoal de ninguém). Exceção: antes do par entrar, quem criou o espaço sobe e
-- ajusta o perfil dele(a). Um perfil ausente de quem já entrou só pode ser criado pela própria pessoa:
-- criá-lo com share_personal_finances ligado também abriria seu histórico privado. Uma linha existente ainda
-- passa no INSERT para ON CONFLICT DO NOTHING; qualquer atualização passa pela política própria. Sem delete.
drop policy if exists couple_rw on profiles;
drop policy if exists profiles_read on profiles;
drop policy if exists profiles_insert on profiles;
drop policy if exists profiles_update on profiles;
create policy profiles_read on profiles for select using (couple_id = my_couple_id());
create policy profiles_insert on profiles for insert with check (
  couple_id = my_couple_id() and (id = my_partner_id() or not partner_joined(couple_id, id)
    or exists (select 1 from profiles p where p.couple_id = profiles.couple_id and p.id = profiles.id))
);
create policy profiles_update on profiles for update
  using (couple_id = my_couple_id() and (id = my_partner_id() or not partner_joined(couple_id, id)))
  with check (couple_id = my_couple_id() and (id = my_partner_id() or not partner_joined(couple_id, id)));
-- events e medication_logs têm políticas próprias mais abaixo (privacidade); a antiga "couple_rw" sai
drop policy if exists couple_rw on events;
-- Pedido de ajuda e lembrete carinhoso: só quem pede (ou manda) cria; os dois atualizam (aceitar, resolver,
-- marcar como visto); ninguém apaga (remoção é exclusão lógica). O app grava por upsert, e no Postgres o with
-- check do insert vale também quando a linha já existe e vira update: por isso "ou a linha já existe".
create or replace function help_request_exists(p_id uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from help_requests where id = p_id and couple_id = my_couple_id())
$$;
create or replace function nudge_exists(p_id uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from nudges where id = p_id and couple_id = my_couple_id())
$$;
revoke all on function help_request_exists(uuid), nudge_exists(uuid) from public, anon;
grant execute on function help_request_exists(uuid), nudge_exists(uuid) to authenticated;
drop policy if exists couple_rw on help_requests;
drop policy if exists help_read on help_requests;
drop policy if exists help_insert on help_requests;
drop policy if exists help_update on help_requests;
create policy help_read on help_requests for select using (couple_id = my_couple_id());
create policy help_insert on help_requests for insert
  with check (couple_id = my_couple_id() and (requester_id = my_partner_id() or help_request_exists(id)));
create policy help_update on help_requests for update using (couple_id = my_couple_id()) with check (couple_id = my_couple_id());
drop policy if exists couple_rw on nudges;
drop policy if exists nudges_read on nudges;
drop policy if exists nudges_insert on nudges;
drop policy if exists nudges_update on nudges;
create policy nudges_read on nudges for select using (couple_id = my_couple_id());
create policy nudges_insert on nudges for insert
  with check (couple_id = my_couple_id() and ("from" = my_partner_id() or nudge_exists(id)));
create policy nudges_update on nudges for update using (couple_id = my_couple_id()) with check (couple_id = my_couple_id());
drop policy if exists couple_rw on medication_logs;

-- Compromissos: do casal (owner_id nulo) ou meus. "Meu · só você vê" não chega ao par nem pode ser
-- alterado por ele(a). Gravação por comando: "for all" também valeria para SELECT.
drop policy if exists events_read on events;
create policy events_read on events for select using (
  couple_id = my_couple_id() and (owner_id is null or owner_id = my_partner_id())
);
drop policy if exists events_insert on events;
create policy events_insert on events for insert with check (
  couple_id = my_couple_id() and (owner_id is null or owner_id = my_partner_id())
);
drop policy if exists events_update on events;
create policy events_update on events for update using (
  couple_id = my_couple_id() and (owner_id is null or owner_id = my_partner_id())
) with check (couple_id = my_couple_id() and (owner_id is null or owner_id = my_partner_id()));
drop policy if exists events_delete on events;
create policy events_delete on events for delete using (
  couple_id = my_couple_id() and (owner_id is null or owner_id = my_partner_id())
);

-- Tarefas: do casal, minhas, enviadas por mim ou visíveis pelo dono (arquivadas também descem, para o
-- arquivamento chegar ao outro aparelho; o app as esconde)
drop policy if exists tasks_read on tasks;
create policy tasks_read on tasks for select using (
  couple_id = my_couple_id() and (
    assigned_to is null or assigned_to = my_partner_id() or sent_by = my_partner_id() or visible_to_partner
  )
);
-- Gravação separada por comando: uma política "for all" também vale para SELECT (políticas permissivas
-- somam com OR) e vazaria as tarefas privadas do par. Alterar/apagar só o que a pessoa consegue ver.
drop policy if exists tasks_write on tasks;
drop policy if exists tasks_insert on tasks;
create policy tasks_insert on tasks for insert with check (couple_id = my_couple_id());
drop policy if exists tasks_update on tasks;
create policy tasks_update on tasks for update using (
  couple_id = my_couple_id() and (
    assigned_to is null or assigned_to = my_partner_id() or sent_by = my_partner_id() or visible_to_partner
  )
) with check (couple_id = my_couple_id());
drop policy if exists tasks_delete on tasks;
create policy tasks_delete on tasks for delete using (
  couple_id = my_couple_id() and (
    assigned_to is null or assigned_to = my_partner_id() or sent_by = my_partner_id() or visible_to_partner
  )
);

-- Remédios: meus, rotinas da casa, ou do par com rede de apoio ligada
drop policy if exists meds_read on medications;
create policy meds_read on medications for select using (
  couple_id = my_couple_id() and (owner_id is null or owner_id = my_partner_id() or notify_partner_on_delay)
);
-- Gravar só o que é meu ou rotina da casa; o with check impede criar ou passar um remédio para o nome do par
drop policy if exists meds_write on medications;
drop policy if exists meds_insert on medications;
create policy meds_insert on medications for insert with check (
  couple_id = my_couple_id() and (owner_id is null or owner_id = my_partner_id())
);
drop policy if exists meds_update on medications;
create policy meds_update on medications for update using (
  couple_id = my_couple_id() and (owner_id is null or owner_id = my_partner_id())
) with check (couple_id = my_couple_id() and (owner_id is null or owner_id = my_partner_id()));
drop policy if exists meds_delete on medications;
create policy meds_delete on medications for delete using (
  couple_id = my_couple_id() and (owner_id is null or owner_id = my_partner_id())
);

-- Doses: seguem o remédio. Só existe dose visível de remédio visível (meu, da casa ou com rede de apoio);
-- a subconsulta passa pelo RLS de medications. Quem apoia confirma a dose do par, então grava também.
drop policy if exists logs_read on medication_logs;
create policy logs_read on medication_logs for select using (
  couple_id = my_couple_id() and exists (select 1 from medications m where m.id = medication_logs.medication_id)
);
drop policy if exists logs_insert on medication_logs;
create policy logs_insert on medication_logs for insert with check (
  couple_id = my_couple_id() and exists (select 1 from medications m where m.id = medication_logs.medication_id)
);
drop policy if exists logs_update on medication_logs;
create policy logs_update on medication_logs for update using (
  couple_id = my_couple_id() and exists (select 1 from medications m where m.id = medication_logs.medication_id)
) with check (couple_id = my_couple_id() and exists (select 1 from medications m where m.id = medication_logs.medication_id));
drop policy if exists logs_delete on medication_logs;
create policy logs_delete on medication_logs for delete using (
  couple_id = my_couple_id() and exists (select 1 from medications m where m.id = medication_logs.medication_id)
);

-- Privacidade financeira (doc 04, seção 4): espelho de src/domain/privacy.ts
drop policy if exists tx_read on transactions;
create policy tx_read on transactions for select using (
  couple_id = my_couple_id() and (
    created_by = my_partner_id()
    or scope = 'COUPLE'
    or (
      scope = 'PERSONAL' and is_secret_gift = false and exists (
        select 1 from profiles p
        where p.couple_id = transactions.couple_id and p.id = transactions.created_by and p.share_personal_finances = true
      )
    )
  )
);
-- Só o autor grava lançamentos pessoais; gastos do casal qualquer um dos dois
drop policy if exists tx_write on transactions;
drop policy if exists tx_insert on transactions;
create policy tx_insert on transactions for insert with check (
  couple_id = my_couple_id() and (scope = 'COUPLE' or created_by = my_partner_id())
);
drop policy if exists tx_update on transactions;
create policy tx_update on transactions for update using (
  couple_id = my_couple_id() and (scope = 'COUPLE' or created_by = my_partner_id())
) with check (couple_id = my_couple_id() and (scope = 'COUPLE' or created_by = my_partner_id()));
drop policy if exists tx_delete on transactions;
create policy tx_delete on transactions for delete using (
  couple_id = my_couple_id() and (scope = 'COUPLE' or created_by = my_partner_id())
);

-- =====================================================================
-- Iteração 3: nuvem entre aparelhos (pareamento por convite + exclusão lógica)
-- =====================================================================
-- No Supabase o pgcrypto fica no schema "extensions" (digest() não está em public): as funções
-- que usam digest() incluem "extensions" no search_path.
create extension if not exists pgcrypto;

-- Exclusão lógica: remoções (ex.: Desfazer) chegam ao outro aparelho pelo pull incremental
do $$
declare t text;
begin
  foreach t in array array['tasks','events','medications','medication_logs','transactions','help_requests','nudges'] loop
    execute format('alter table %I add column if not exists deleted boolean not null default false', t);
    execute format('create index if not exists %I on %I (couple_id, updated_at)', 'idx_' || t || '_pull', t);
  end loop;
end $$;
alter table couples add column if not exists updated_at timestamptz not null default now();
alter table couples add column if not exists invite_code text;
alter table couples alter column invite_code drop not null;

-- Modo dual: migra espaços antigos como casal e preserva os dados existentes.
alter table couples add column if not exists mode text not null default 'COUPLE';
alter table couples drop constraint if exists couples_mode_check;
alter table couples add constraint couples_mode_check check (mode in ('SOLO', 'COUPLE'));
alter table couples add column if not exists solo_owner_id text;
update couples c set solo_owner_id = coalesce(
  (select m.partner_id from couple_members m where m.couple_id = c.id and m.revoked_at is null order by m.partner_id limit 1), 'A'
) where c.mode = 'SOLO' and c.solo_owner_id is null;
alter table couples drop constraint if exists couples_solo_owner_id_check;
alter table couples add constraint couples_solo_owner_id_check check (solo_owner_id in ('A', 'B'));
alter table couples drop constraint if exists couples_mode_owner_check;
alter table couples add constraint couples_mode_owner_check check (
  (mode = 'SOLO' and solo_owner_id is not null) or (mode = 'COUPLE' and solo_owner_id is null)
);
alter table profiles add column if not exists monthly_budget_cents integer;
alter table profiles add column if not exists enabled_modules jsonb;
alter table tasks add column if not exists steps jsonb not null default '[]'::jsonb;
alter table tasks add column if not exists postpone_count integer not null default 0;

-- Convites guardam só o hash do código; valem 7 dias e uma vez
create table if not exists couple_invites (
  code_hash text primary key,
  couple_id text not null references couples (id) on delete cascade,
  partner_id text not null check (partner_id in ('A', 'B')),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz
);
alter table couple_invites enable row level security; -- sem política: só as funções abaixo acessam
alter table couple_members enable row level security;
drop policy if exists members_read on couple_members;
create policy members_read on couple_members for select using (couple_id = my_couple_id() and revoked_at is null);

-- Cria o espaço na nuvem. A assinatura com dono permite que B suba seu Solo ou o mesmo espaço
-- retomado como Casal antes da primeira conexão, sem trocar a autoria dos registros.
create or replace function create_couple(p_couple_id text, p_split_mode text, p_ratio_a_bps integer, p_mode text, p_owner_id text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_owner_id is null or p_owner_id not in ('A', 'B') then
    raise exception 'invalid space owner' using errcode = '22023';
  end if;
  if exists (select 1 from couple_members where user_id = auth.uid() and revoked_at is null) then raise exception 'already paired'; end if;
  insert into couples (id, split_mode, ratio_a_bps, mode, solo_owner_id)
    values (p_couple_id, p_split_mode, p_ratio_a_bps, p_mode, case when p_mode = 'SOLO' then p_owner_id else null end);
  insert into couple_members (couple_id, user_id, partner_id) values (p_couple_id, auth.uid(), p_owner_id);
  return p_couple_id;
end $$;

-- Dono A por padrão sem sobrecargas com DEFAULT ambíguas para o PostgREST.
create or replace function create_couple(p_couple_id text, p_split_mode text, p_ratio_a_bps integer, p_mode text)
returns text language sql security definer set search_path = public as $$
  select create_couple(p_couple_id, p_split_mode, p_ratio_a_bps, p_mode, 'A')
$$;

-- Assinatura anterior: aparelhos antigos continuam criando espaços de casal.
create or replace function create_couple(p_couple_id text, p_split_mode text, p_ratio_a_bps integer)
returns text language sql security definer set search_path = public as $$
  select create_couple(p_couple_id, p_split_mode, p_ratio_a_bps, 'COUPLE')
$$;

-- Registra o convite do par (o código em texto claro nunca é gravado)
create or replace function create_invite(p_code text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_couple text := my_couple_id(); v_partner text; v_who text; v_mode text;
begin
  if v_couple is null then raise exception 'not paired'; end if;
  select c.mode into v_mode from couples c where c.id = v_couple for update;
  select m.partner_id into v_who from couple_members m where m.couple_id = v_couple and m.user_id = auth.uid() and m.revoked_at is null;
  if v_who is null then raise exception 'not paired' using errcode = '42501'; end if;
  if v_mode <> 'COUPLE' then raise exception 'invite requires couple mode'; end if;
  v_partner := case v_who when 'A' then 'B' else 'A' end;
  if exists (select 1 from couple_members where couple_id = v_couple and partner_id = v_partner and revoked_at is null) then raise exception 'partner already joined'; end if;
  delete from couple_invites where couple_id = v_couple;
  insert into couple_invites (code_hash, couple_id, partner_id)
  values (encode(digest(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex'), v_couple, v_partner);
end $$;

-- Entra no espaço com o convite: devolve o casal e qual parceiro a pessoa é
create or replace function join_couple(p_code text)
returns table (couple_id text, partner_id text) language plpgsql security definer set search_path = public, extensions as $$
declare v_inv couple_invites; v_couple text; v_mode text; v_hash text; v_member couple_members;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  v_hash := encode(digest(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex');
  select i.couple_id into v_couple from couple_invites i where i.code_hash = v_hash;
  if v_couple is null then raise exception 'invalid invite'; end if;
  -- A ordem de locks é sempre espaço, depois convite. A conversão usa a mesma ordem.
  select c.mode into v_mode from couples c where c.id = v_couple for update;
  if v_mode <> 'COUPLE' then raise exception 'invite requires couple mode'; end if;
  select * into v_inv from couple_invites i
   where i.code_hash = v_hash and i.couple_id = v_couple
     and used_at is null and expires_at > now()
   for update;
  if not found then raise exception 'invalid invite'; end if;
  if exists (select 1 from couple_members m where m.user_id = auth.uid() and m.revoked_at is null) then raise exception 'already paired'; end if;
  select * into v_member from couple_members m where m.couple_id = v_couple and m.partner_id = v_inv.partner_id for update;
  if found then
    if v_member.user_id <> auth.uid() then raise exception 'partner slot belongs to another account' using errcode = '42501'; end if;
    if v_member.revoked_at is null then raise exception 'partner already joined'; end if;
    update couple_members m set revoked_at = null where m.couple_id = v_couple and m.partner_id = v_inv.partner_id;
  else
    insert into couple_members (couple_id, user_id, partner_id) values (v_couple, auth.uid(), v_inv.partner_id);
  end if;
  update couple_invites set used_at = now() where code_hash = v_inv.code_hash;
  return query select v_inv.couple_id, v_inv.partner_id;
end $$;

-- Quem sou eu no espaço (usado ao entrar em um aparelho novo)
create or replace function my_membership()
returns table (couple_id text, partner_id text) language sql stable security definer set search_path = public as $$
  select couple_id, partner_id from couple_members where user_id = auth.uid() and revoked_at is null
$$;

-- Converte o espaço inteiro sem alterar entidades, pessoas ou autoria histórica.
create or replace function convert_to_solo()
returns table (solo_owner_id text, updated_at timestamptz) language plpgsql security definer set search_path = public as $$
declare v_couple text := my_couple_id(); v_who text; v_mode text; v_owner text; v_now timestamptz := clock_timestamp();
begin
  if auth.uid() is null or v_couple is null then raise exception 'not paired' using errcode = '42501'; end if;
  select c.mode, c.solo_owner_id into v_mode, v_owner from couples c where c.id = v_couple for update;
  -- Outro membro pode ter convertido enquanto esta chamada aguardava o lock.
  select m.partner_id into v_who from couple_members m where m.couple_id = v_couple and m.user_id = auth.uid() and m.revoked_at is null;
  if v_who is null or (v_mode = 'SOLO' and v_owner is distinct from v_who) then raise exception 'not the space owner' using errcode = '42501'; end if;
  update couple_members m set revoked_at = v_now where m.couple_id = v_couple and m.partner_id <> v_who and m.revoked_at is null;
  delete from couple_invites i where i.couple_id = v_couple;
  delete from push_subscriptions s where s.couple_id = v_couple and s.partner_id <> v_who;
  if v_mode <> 'SOLO' then
    update couples c set mode = 'SOLO', solo_owner_id = v_who, invite_code = null, updated_at = v_now where c.id = v_couple;
  end if;
  return query select c.solo_owner_id, c.updated_at from couples c where c.id = v_couple;
end $$;

-- Só o dono Solo ativo restaura o modo Casal; o antigo par continua revogado até aceitar outro convite.
create or replace function restore_couple()
returns table (solo_owner_id text, updated_at timestamptz) language plpgsql security definer set search_path = public as $$
declare v_couple text := my_couple_id(); v_who text; v_mode text; v_owner text;
begin
  if auth.uid() is null or v_couple is null then raise exception 'not paired' using errcode = '42501'; end if;
  select c.mode, c.solo_owner_id into v_mode, v_owner from couples c where c.id = v_couple for update;
  select m.partner_id into v_who from couple_members m where m.couple_id = v_couple and m.user_id = auth.uid() and m.revoked_at is null;
  if v_who is null or (v_mode = 'SOLO' and v_owner is distinct from v_who) then raise exception 'not the space owner' using errcode = '42501'; end if;
  if v_mode = 'SOLO' then
    update couples c set mode = 'COUPLE', solo_owner_id = null, updated_at = clock_timestamp() where c.id = v_couple;
  end if;
  return query select c.solo_owner_id, c.updated_at from couples c where c.id = v_couple;
end $$;

-- INVOKER: REST continua atualizando divisão e datas, mas só as RPCs, como proprietárias da tabela,
-- podem alterar modo/dono. Payloads antigos não podem desfazer uma conversão nem tomar posse do espaço.
create or replace function protect_couple_mode() returns trigger language plpgsql set search_path = public as $$
begin
  if (new.mode is distinct from old.mode or new.solo_owner_id is distinct from old.solo_owner_id)
    and current_user <> (select pg_get_userbyid(c.relowner) from pg_class c where c.oid = tg_relid) then
    raise exception 'space mode changes require the dedicated RPC' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists trg_couples_mode on couples;
create trigger trg_couples_mode before update on couples for each row execute function protect_couple_mode();

revoke all on function create_couple(text, text, integer), create_couple(text, text, integer, text), create_couple(text, text, integer, text, text), create_invite(text), join_couple(text), my_membership(), convert_to_solo(), restore_couple() from public, anon;
revoke all on function partner_joined(text, text) from public, anon;
grant execute on function partner_joined(text, text) to authenticated;
grant execute on function create_couple(text, text, integer), create_couple(text, text, integer, text), create_couple(text, text, integer, text, text), create_invite(text), join_couple(text), my_membership(), convert_to_solo(), restore_couple() to authenticated;

-- Cursor de pull carimbado pelo servidor: relógios diferentes entre aparelhos não fazem perder alterações.
-- updated_at continua sendo o relógio de quem editou (usado para "última edição vence").
create or replace function touch_synced_at() returns trigger language plpgsql as $$
begin
  new.synced_at := clock_timestamp();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['couples','profiles','tasks','events','medications','medication_logs','transactions','help_requests','nudges'] loop
    execute format('alter table %I add column if not exists synced_at timestamptz not null default clock_timestamp()', t);
    execute format('drop trigger if exists trg_%I_synced on %I', t, t);
    execute format('create trigger trg_%I_synced before insert or update on %I for each row execute function touch_synced_at()', t, t);
  end loop;
end $$;

-- =====================================================================
-- Iteração 5: cadastro de remédios, rotinas e compromissos pelo app
-- =====================================================================
-- Compromisso pode ser "conta que vence" (marcador triangular no calendário)
alter table events drop constraint if exists events_kind_check;
alter table events add constraint events_kind_check check (kind in ('COUPLE', 'HEALTH', 'PERSONAL', 'BILL'));
-- Rotina da casa continua confirmável por qualquer um (owner_id nulo); "responsável" é só referência
alter table medications add column if not exists assignee text check (assignee in ('A', 'B'));
-- Unidade do estoque (comprimidos, unidades, sachês...)
alter table medications add column if not exists stock_unit text;

-- =====================================================================
-- Iteração 9: ciclo menstrual (dado de saúde; espelho de src/domain/cycle.ts)
-- =====================================================================
-- Ajustes: um por pessoa, legíveis pelo casal para o par saber na hora que o compartilhamento mudou
-- (uma linha que some não avisa ninguém). Com share NONE a linha não diz nada: janela nula (check abaixo)
-- e durações mascaradas pelo app. GENTLE = o par vê só a janela publicada; FULL = vê também os registros.
-- Só a dona grava.
create table if not exists cycle_settings (
  id text not null check (id in ('A', 'B')),
  couple_id text not null references couples (id) on delete cascade,
  share text not null default 'NONE' check (share in ('NONE', 'GENTLE', 'FULL')),
  cycle_days integer not null default 28 check (cycle_days between 20 and 45),
  period_days integer not null default 5 check (period_days between 2 and 10),
  suggest_calm boolean not null default true,
  sensitive_from date,
  sensitive_to date,
  updated_at timestamptz not null default now(),
  primary key (couple_id, id),
  -- "Só eu vejo" nunca publica a janela
  check (share <> 'NONE' or (sensitive_from is null and sensitive_to is null))
);

create table if not exists cycle_logs (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  owner_id text not null check (owner_id in ('A', 'B')),
  start_date date not null,
  end_date date,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  check (end_date is null or end_date >= start_date)
);
create index if not exists idx_cycle_logs_pull on cycle_logs (couple_id, updated_at);

alter table cycle_settings enable row level security;
alter table cycle_logs enable row level security;

drop policy if exists cycle_settings_read on cycle_settings;
create policy cycle_settings_read on cycle_settings for select using (couple_id = my_couple_id());
drop policy if exists cycle_settings_insert on cycle_settings;
create policy cycle_settings_insert on cycle_settings for insert with check (couple_id = my_couple_id() and id = my_partner_id());
drop policy if exists cycle_settings_update on cycle_settings;
create policy cycle_settings_update on cycle_settings for update using (couple_id = my_couple_id() and id = my_partner_id())
  with check (couple_id = my_couple_id() and id = my_partner_id());
drop policy if exists cycle_settings_delete on cycle_settings;
create policy cycle_settings_delete on cycle_settings for delete using (couple_id = my_couple_id() and id = my_partner_id());

-- Registros: da dona, ou do par só com "Tudo" (a subconsulta passa pelo RLS de cycle_settings)
drop policy if exists cycle_logs_read on cycle_logs;
create policy cycle_logs_read on cycle_logs for select using (
  couple_id = my_couple_id() and (
    owner_id = my_partner_id() or exists (
      select 1 from cycle_settings s where s.couple_id = cycle_logs.couple_id and s.id = cycle_logs.owner_id and s.share = 'FULL'
    )
  )
);
drop policy if exists cycle_logs_insert on cycle_logs;
create policy cycle_logs_insert on cycle_logs for insert with check (couple_id = my_couple_id() and owner_id = my_partner_id());
drop policy if exists cycle_logs_update on cycle_logs;
create policy cycle_logs_update on cycle_logs for update using (couple_id = my_couple_id() and owner_id = my_partner_id())
  with check (couple_id = my_couple_id() and owner_id = my_partner_id());
drop policy if exists cycle_logs_delete on cycle_logs;
create policy cycle_logs_delete on cycle_logs for delete using (couple_id = my_couple_id() and owner_id = my_partner_id());

do $$
declare t text;
begin
  foreach t in array array['cycle_settings','cycle_logs'] loop
    execute format('alter table %I add column if not exists synced_at timestamptz not null default clock_timestamp()', t);
    execute format('drop trigger if exists trg_%I_synced on %I', t, t);
    execute format('create trigger trg_%I_synced before insert or update on %I for each row execute function touch_synced_at()', t, t);
  end loop;
end $$;

-- =====================================================================
-- Iteração 10: anticoncepcional em cartela (comprimidos + pausa); null = remédio comum
-- =====================================================================
alter table medications add column if not exists pack jsonb;
-- Cor e ícone do cartão em Cuidados; null = o app escolhe
alter table medications add column if not exists color text check (color is null or length(color) <= 20);
alter table medications add column if not exists icon text check (icon is null or length(icon) <= 20);

-- =====================================================================
-- Iteração 11: lista de compras do casal (qualquer um dos dois adiciona, marca e tira)
-- =====================================================================
create table if not exists shopping_items (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  title text not null check (length(title) between 1 and 60),
  quantity text check (quantity is null or length(quantity) <= 20),
  category text not null check (category in ('MARKET', 'PHARMACY', 'HOME', 'OTHER')),
  added_by text not null check (added_by in ('A', 'B')),
  checked boolean not null default false,
  checked_by text check (checked_by in ('A', 'B')),
  source_medication_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_shopping_items_pull on shopping_items (couple_id, updated_at);
alter table shopping_items enable row level security;

drop policy if exists shopping_read on shopping_items;
create policy shopping_read on shopping_items for select using (couple_id = my_couple_id());
drop policy if exists shopping_insert on shopping_items;
create policy shopping_insert on shopping_items for insert with check (couple_id = my_couple_id() and added_by in ('A', 'B'));
drop policy if exists shopping_update on shopping_items;
create policy shopping_update on shopping_items for update using (couple_id = my_couple_id()) with check (couple_id = my_couple_id());
drop policy if exists shopping_delete on shopping_items;
create policy shopping_delete on shopping_items for delete using (couple_id = my_couple_id());
drop trigger if exists trg_shopping_items_synced on shopping_items;
create trigger trg_shopping_items_synced before insert or update on shopping_items for each row execute function touch_synced_at();

-- =====================================================================
-- Iteração 12: datas especiais (do casal) e ideias de presente (só de quem anotou: é surpresa)
-- =====================================================================
create table if not exists special_dates (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  title text not null check (length(title) between 1 and 60),
  date date not null,
  kind text not null check (kind in ('ANNIVERSARY', 'BIRTHDAY', 'OTHER')),
  person_id text check (person_id in ('A', 'B')),
  created_by text not null check (created_by in ('A', 'B')),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_special_dates_pull on special_dates (couple_id, updated_at);

create table if not exists gift_ideas (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  owner_id text not null check (owner_id in ('A', 'B')),
  title text not null check (length(title) between 1 and 80),
  note text not null default '' check (length(note) <= 280),
  special_date_id uuid,
  status text not null check (status in ('IDEA', 'BOUGHT', 'GIVEN')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_gift_ideas_pull on gift_ideas (couple_id, updated_at);

alter table special_dates enable row level security;
alter table gift_ideas enable row level security;

drop policy if exists special_dates_read on special_dates;
create policy special_dates_read on special_dates for select using (couple_id = my_couple_id());
drop policy if exists special_dates_insert on special_dates;
create policy special_dates_insert on special_dates for insert with check (couple_id = my_couple_id());
drop policy if exists special_dates_update on special_dates;
create policy special_dates_update on special_dates for update using (couple_id = my_couple_id()) with check (couple_id = my_couple_id());
drop policy if exists special_dates_delete on special_dates;
create policy special_dates_delete on special_dates for delete using (couple_id = my_couple_id());

-- Presente: o par não lê, não grava e nem fica sabendo que existe
drop policy if exists gift_ideas_read on gift_ideas;
create policy gift_ideas_read on gift_ideas for select using (couple_id = my_couple_id() and owner_id = my_partner_id());
drop policy if exists gift_ideas_insert on gift_ideas;
create policy gift_ideas_insert on gift_ideas for insert with check (couple_id = my_couple_id() and owner_id = my_partner_id());
drop policy if exists gift_ideas_update on gift_ideas;
create policy gift_ideas_update on gift_ideas for update using (couple_id = my_couple_id() and owner_id = my_partner_id())
  with check (couple_id = my_couple_id() and owner_id = my_partner_id());
drop policy if exists gift_ideas_delete on gift_ideas;
create policy gift_ideas_delete on gift_ideas for delete using (couple_id = my_couple_id() and owner_id = my_partner_id());

do $$
declare t text;
begin
  foreach t in array array['special_dates','gift_ideas'] loop
    execute format('drop trigger if exists trg_%I_synced on %I', t, t);
    execute format('create trigger trg_%I_synced before insert or update on %I for each row execute function touch_synced_at()', t, t);
  end loop;
end $$;

-- =====================================================================
-- Iteração 13: check-in do dia e "o que me acalma" (cada um grava o seu; o casal lê)
-- =====================================================================
create table if not exists mood_checkins (
  id text not null, -- ownerId@data: um por pessoa por dia (repete entre casais, por isso a chave inclui o casal)
  couple_id text not null references couples (id) on delete cascade,
  owner_id text not null check (owner_id in ('A', 'B')),
  date date not null,
  mood text not null check (mood in ('GOOD', 'LOW_ENERGY', 'NEED_CARE', 'NEED_SPACE', 'OVERWHELMED')),
  note text not null default '' check (length(note) <= 120),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (couple_id, id)
);
-- Bancos criados antes: a chave era só "id" e o "A@2026-11-07" de um casal colidia com o de outro. Troca uma vez.
do $$
declare pk text;
begin
  select c.conname into pk from pg_constraint c
   where c.conrelid = 'mood_checkins'::regclass and c.contype = 'p' and array_length(c.conkey, 1) = 1;
  if pk is not null then
    execute format('alter table mood_checkins drop constraint %I', pk);
    alter table mood_checkins add primary key (couple_id, id);
  end if;
end $$;
create index if not exists idx_mood_checkins_pull on mood_checkins (couple_id, updated_at);

create table if not exists comfort_items (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  owner_id text not null check (owner_id in ('A', 'B')),
  text text not null check (length(text) between 3 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_comfort_items_pull on comfort_items (couple_id, updated_at);

do $$
declare t text;
begin
  foreach t in array array['mood_checkins','comfort_items'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_read', t);
    execute format('create policy %I on %I for select using (couple_id = my_couple_id())', t || '_read', t);
    execute format('drop policy if exists %I on %I', t || '_insert', t);
    execute format('create policy %I on %I for insert with check (couple_id = my_couple_id() and owner_id = my_partner_id())', t || '_insert', t);
    execute format('drop policy if exists %I on %I', t || '_update', t);
    execute format('create policy %I on %I for update using (couple_id = my_couple_id() and owner_id = my_partner_id()) with check (couple_id = my_couple_id() and owner_id = my_partner_id())', t || '_update', t);
    execute format('drop policy if exists %I on %I', t || '_delete', t);
    execute format('create policy %I on %I for delete using (couple_id = my_couple_id() and owner_id = my_partner_id())', t || '_delete', t);
    execute format('drop trigger if exists trg_%I_synced on %I', t, t);
    execute format('create trigger trg_%I_synced before insert or update on %I for each row execute function touch_synced_at()', t, t);
  end loop;
end $$;

-- =====================================================================
-- Iteração 14: fazer junto (body doubling) e caixinhas (metas do casal; os dois gravam)
-- =====================================================================
create table if not exists focus_sessions (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  started_by text not null check (started_by in ('A', 'B')),
  title text not null check (length(title) between 1 and 80),
  task_id uuid,
  duration_min integer not null check (duration_min between 5 and 120),
  started_at timestamptz not null,
  ends_at timestamptz not null,
  joined_by text check (joined_by in ('A', 'B')),
  status text not null check (status in ('RUNNING', 'DONE', 'CANCELLED')),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_focus_sessions_pull on focus_sessions (couple_id, updated_at);

create table if not exists savings_goals (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  title text not null check (length(title) between 1 and 60),
  target_cents bigint not null check (target_cents > 0),
  saved_cents bigint not null default 0 check (saved_cents >= 0),
  deadline date,
  created_by text not null check (created_by in ('A', 'B')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_savings_goals_pull on savings_goals (couple_id, updated_at);

do $$
declare t text;
begin
  foreach t in array array['savings_goals'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_read', t);
    execute format('create policy %I on %I for select using (couple_id = my_couple_id())', t || '_read', t);
    execute format('drop policy if exists %I on %I', t || '_insert', t);
    execute format('create policy %I on %I for insert with check (couple_id = my_couple_id())', t || '_insert', t);
    execute format('drop policy if exists %I on %I', t || '_update', t);
    execute format('create policy %I on %I for update using (couple_id = my_couple_id()) with check (couple_id = my_couple_id())', t || '_update', t);
    execute format('drop policy if exists %I on %I', t || '_delete', t);
    execute format('create policy %I on %I for delete using (couple_id = my_couple_id())', t || '_delete', t);
    execute format('drop trigger if exists trg_%I_synced on %I', t, t);
    execute format('create trigger trg_%I_synced before insert or update on %I for each row execute function touch_synced_at()', t, t);
  end loop;
end $$;

-- Foco individual usa joined_by = started_by. O título de uma tarefa privada também não pode
-- vazar por um foco conjunto antigo. Esta função só devolve a autorização, nunca o conteúdo da tarefa.
create or replace function focus_task_shared(p_task_id uuid, p_couple_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select (p_couple_id = my_couple_id() or session_user = 'ampara_worker' or current_setting('role') = 'ampara_worker')
    and (p_task_id is null or exists (
      select 1 from tasks where id = p_task_id and couple_id = p_couple_id and not deleted
        and (assigned_to is null or visible_to_partner or (sent_by is not null and sent_by <> assigned_to))
    ))
$$;
revoke all on function focus_task_shared(uuid, text) from public, anon;
grant execute on function focus_task_shared(uuid, text) to authenticated;

-- O INSERT do upsert também é verificado ao entrar num convite já existente, como em help_requests.
create or replace function focus_session_exists(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from focus_sessions where id = p_id and couple_id = my_couple_id()
    and joined_by is distinct from started_by and focus_task_shared(task_id, couple_id))
$$;
revoke all on function focus_session_exists(uuid) from public, anon;
grant execute on function focus_session_exists(uuid) to authenticated;

alter table focus_sessions enable row level security;
drop policy if exists focus_sessions_read on focus_sessions;
drop policy if exists focus_sessions_insert on focus_sessions;
drop policy if exists focus_sessions_update on focus_sessions;
drop policy if exists focus_sessions_delete on focus_sessions;
create policy focus_sessions_read on focus_sessions for select using (
  couple_id = my_couple_id() and (started_by = my_partner_id()
    or (joined_by is distinct from started_by and focus_task_shared(task_id, couple_id)))
);
create policy focus_sessions_insert on focus_sessions for insert with check (
  couple_id = my_couple_id() and (started_by = my_partner_id() or focus_session_exists(id))
);
create policy focus_sessions_update on focus_sessions for update
  using (couple_id = my_couple_id() and (started_by = my_partner_id()
    or (joined_by is distinct from started_by and focus_task_shared(task_id, couple_id))))
  with check (couple_id = my_couple_id() and (started_by = my_partner_id()
    or (joined_by is distinct from started_by and focus_task_shared(task_id, couple_id))));
create policy focus_sessions_delete on focus_sessions for delete using (
  couple_id = my_couple_id() and (started_by = my_partner_id()
    or (joined_by is distinct from started_by and focus_task_shared(task_id, couple_id)))
);

-- UPDATE não pode trocar a autoria nem mover o registro entre espaços, mesmo passando pelo WITH CHECK.
create or replace function protect_focus_identity() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.id is distinct from old.id or new.couple_id is distinct from old.couple_id or new.started_by is distinct from old.started_by then
    raise exception 'focus identity cannot change' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists trg_focus_identity on focus_sessions;
create trigger trg_focus_identity before update on focus_sessions for each row execute function protect_focus_identity();
drop trigger if exists trg_focus_sessions_synced on focus_sessions;
create trigger trg_focus_sessions_synced before insert or update on focus_sessions for each row execute function touch_synced_at();

-- =====================================================================
-- Iteração 16: lembretes com a tela bloqueada (Web Push)
-- =====================================================================
-- Aparelhos inscritos. O endpoint identifica o navegador; trocar de pessoa no mesmo navegador move a inscrição.
create table if not exists push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://'),
  couple_id text not null references couples (id) on delete cascade,
  partner_id text not null check (partner_id in ('A', 'B')),
  p256dh text not null,
  auth text not null,
  tz text not null default 'America/Sao_Paulo',
  -- false: a tela bloqueada mostra só "Hora do seu remédio" (nome do remédio é dado de saúde)
  show_details boolean not null default false,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
alter table push_subscriptions enable row level security;
drop policy if exists push_subscriptions_read on push_subscriptions;
create policy push_subscriptions_read on push_subscriptions for select using (couple_id = my_couple_id() and partner_id = my_partner_id());
drop policy if exists push_subscriptions_delete on push_subscriptions;
create policy push_subscriptions_delete on push_subscriptions for delete using (couple_id = my_couple_id() and partner_id = my_partner_id());

-- Chaves VAPID (o worker gera na primeira vez) e registro do que já foi enviado: sem política, só o worker acessa
create table if not exists push_config (
  id integer primary key check (id = 1),
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);
alter table push_config enable row level security;
create table if not exists push_sent (
  key text primary key,
  sent_at timestamptz not null default now()
);
alter table push_sent enable row level security;

create or replace function push_public_key() returns text language sql stable security definer set search_path = public as $$
  select public_key from push_config where id = 1
$$;

-- Iteração 23: preferências de aviso do aparelho (categorias desligadas e horário de silêncio) vão junto.
-- A assinatura mudou (p_prefs): a versão antiga sai para não ficar uma sobrecarga sem preferências.
alter table push_subscriptions add column if not exists prefs jsonb not null default '{}'::jsonb;
drop function if exists save_push_subscription(text, text, text, text, boolean);
create or replace function save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_tz text, p_show_details boolean, p_prefs jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_couple text := my_couple_id(); v_partner text := my_partner_id();
begin
  if v_couple is null then raise exception 'not paired'; end if;
  -- Não recria a inscrição do par se uma conversão revogou o vínculo enquanto a RPC esperava.
  perform 1 from couples c where c.id = v_couple for update;
  select m.partner_id into v_partner from couple_members m where m.couple_id = v_couple and m.user_id = auth.uid() and m.revoked_at is null;
  if v_partner is null then raise exception 'not paired' using errcode = '42501'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100 then raise exception 'invalid subscription'; end if;
  if p_prefs is not null and (jsonb_typeof(p_prefs) <> 'object' or length(p_prefs::text) > 1000) then raise exception 'invalid prefs'; end if;
  insert into push_subscriptions (endpoint, couple_id, partner_id, p256dh, auth, tz, show_details, prefs)
  values (p_endpoint, v_couple, v_partner, p_p256dh, p_auth, coalesce(nullif(p_tz, ''), 'America/Sao_Paulo'), coalesce(p_show_details, false), coalesce(p_prefs, '{}'::jsonb))
  on conflict (endpoint) do update set couple_id = excluded.couple_id, partner_id = excluded.partner_id, p256dh = excluded.p256dh,
    auth = excluded.auth, tz = excluded.tz, show_details = excluded.show_details, prefs = excluded.prefs, created_at = now();
end $$;

create or replace function delete_push_subscription(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint and couple_id = my_couple_id() and partner_id = my_partner_id()
$$;

revoke all on function push_public_key(), save_push_subscription(text, text, text, text, boolean, jsonb), delete_push_subscription(text) from public, anon;
grant execute on function push_public_key(), save_push_subscription(text, text, text, text, boolean, jsonb), delete_push_subscription(text) to authenticated;

-- =====================================================================
-- Iteração 18: baixa, parcelas e contas fixas
-- =====================================================================
alter table transactions add column if not exists paid_at date;
alter table transactions add column if not exists installment_group uuid;
alter table transactions add column if not exists installment_n integer;
alter table transactions add column if not exists installment_total integer;
alter table transactions add column if not exists recurrence_id uuid;
alter table transactions drop constraint if exists transactions_installment_check;
alter table transactions add constraint transactions_installment_check check (
  (installment_group is null and installment_n is null and installment_total is null)
  or (installment_group is not null and installment_total between 2 and 48 and installment_n between 1 and installment_total)
);
create index if not exists idx_tx_installment_group on transactions (installment_group) where installment_group is not null;

-- Conta fixa mensal. Privacidade igual à dos lançamentos: do casal os dois veem e gravam; pessoal só a dona
create table if not exists recurrences (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  created_by text not null check (created_by in ('A', 'B')),
  scope text not null check (scope in ('PERSONAL', 'COUPLE')),
  description text not null check (length(description) between 1 and 60),
  category text not null,
  amount_cents bigint not null check (amount_cents > 0),
  paid_by text not null check (paid_by in ('A', 'B')),
  split_rule text,
  day_of_month integer not null check (day_of_month between 1 and 31),
  start_month text not null check (start_month ~ '^\d{4}-\d{2}$'),
  end_month text check (end_month is null or end_month ~ '^\d{4}-\d{2}$'),
  skip_months jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_recurrences_pull on recurrences (couple_id, updated_at);
alter table recurrences enable row level security;
drop policy if exists recurrences_read on recurrences;
create policy recurrences_read on recurrences for select using (couple_id = my_couple_id() and (scope = 'COUPLE' or created_by = my_partner_id()));
drop policy if exists recurrences_insert on recurrences;
create policy recurrences_insert on recurrences for insert with check (couple_id = my_couple_id() and (scope = 'COUPLE' or created_by = my_partner_id()));
drop policy if exists recurrences_update on recurrences;
create policy recurrences_update on recurrences for update using (couple_id = my_couple_id() and (scope = 'COUPLE' or created_by = my_partner_id()))
  with check (couple_id = my_couple_id() and (scope = 'COUPLE' or created_by = my_partner_id()));
drop policy if exists recurrences_delete on recurrences;
create policy recurrences_delete on recurrences for delete using (couple_id = my_couple_id() and (scope = 'COUPLE' or created_by = my_partner_id()));
drop trigger if exists trg_recurrences_synced on recurrences;
create trigger trg_recurrences_synced before insert or update on recurrences for each row execute function touch_synced_at();

-- A versão mais nova vence também no servidor: um aparelho atrasado (ex.: que gerou de novo a parcela prevista)
-- não desfaz a baixa feita no outro. A linha antiga é regravada com synced_at novo e volta para quem estava atrás.
-- Roda antes de trg_*_synced (gatilhos BEFORE disparam em ordem alfabética: "keep" < "synced").
create or replace function keep_newest() returns trigger language plpgsql as $$
begin
  if new.updated_at < old.updated_at then
    return old;
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['transactions','recurrences'] loop
    execute format('drop trigger if exists trg_%I_keep on %I', t, t);
    execute format('create trigger trg_%I_keep before update on %I for each row execute function keep_newest()', t, t);
  end loop;
end $$;

-- =====================================================================
-- Iteração 19: papel próprio do worker de lembretes (mínimo privilégio)
-- =====================================================================
-- O worker lê só o que os lembretes precisam (remédios, doses, pedidos de ajuda, nomes) e cuida das tabelas de push.
-- Nada de lançamentos, ciclo, presentes, check-in. Sem login aqui: a etapa de migração liga o login com a senha do
-- segredo WORKER_DB_PASSWORD. Políticas "to ampara_worker" valem só para ele (o app continua com as suas).
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'ampara_worker') then
    create role ampara_worker nologin;
  end if;
end $$;
grant ampara_worker to postgres; -- para a validação poder "virar" o worker (set role)
grant usage on schema public to ampara_worker;
grant select on medications, medication_logs, help_requests to ampara_worker;
grant select, update (last_ok_at), delete on push_subscriptions to ampara_worker;
grant select, insert on push_config to ampara_worker;
grant select, insert, delete on push_sent to ampara_worker;

do $$
declare t text;
begin
  foreach t in array array['medications','medication_logs','help_requests','profiles','push_subscriptions','push_config','push_sent'] loop
    execute format('drop policy if exists %I on %I', 'worker_read', t);
    execute format('create policy %I on %I for select to ampara_worker using (true)', 'worker_read', t);
  end loop;
end $$;
drop policy if exists worker_update on push_subscriptions;
create policy worker_update on push_subscriptions for update to ampara_worker using (true) with check (true);
drop policy if exists worker_delete on push_subscriptions;
create policy worker_delete on push_subscriptions for delete to ampara_worker using (true);
drop policy if exists worker_insert on push_config;
create policy worker_insert on push_config for insert to ampara_worker with check (true);
drop policy if exists worker_insert on push_sent;
create policy worker_insert on push_sent for insert to ampara_worker with check (true);
drop policy if exists worker_delete on push_sent;
create policy worker_delete on push_sent for delete to ampara_worker using (true);

-- =====================================================================
-- Iteração 23: avisos por categoria (lembrete carinhoso e foco junto na tela bloqueada)
-- =====================================================================
-- O worker passa a ler os lembretes carinhosos (sobre doses) e as sessões de foco (título e quem chamou).
-- Continua sem lançamentos, ciclo, presentes e check-in: a conta do dia e o recado ficam só dentro do app.
grant select on nudges, focus_sessions to ampara_worker;
do $$
declare t text;
begin
  foreach t in array array['nudges','focus_sessions'] loop
    execute format('drop policy if exists %I on %I', 'worker_read', t);
    execute format('create policy %I on %I for select to ampara_worker using (true)', 'worker_read', t);
  end loop;
end $$;
grant execute on function focus_task_shared(uuid, text) to ampara_worker;
drop policy if exists worker_focus_scope on focus_sessions;
create policy worker_focus_scope on focus_sessions as restrictive for select to ampara_worker using (
  joined_by is distinct from started_by and focus_task_shared(task_id, couple_id)
);

-- =====================================================================
-- Modo dual: compromissos e contas previstas, somente o necessário para os lembretes.
-- =====================================================================
-- O worker não recebe valores, divisão, pagamento, saldos ou o histórico confirmado. Só lê linhas de
-- pessoas com inscrição ativa (ou dados compartilhados de um espaço com inscrição). Políticas do app intactas.
revoke select on couples, events, transactions, profiles from ampara_worker;
grant select (couple_id, id, display_name) on profiles to ampara_worker;
grant select (id, mode) on couples to ampara_worker;
grant select (id, couple_id, title, date, start, owner_id, deleted) on events to ampara_worker;
grant select (id, couple_id, created_by, scope, status, type, competence_date, description, deleted) on transactions to ampara_worker;

drop policy if exists worker_read on couples;
create policy worker_read on couples for select to ampara_worker using (true);
drop policy if exists worker_scope on couples;
create policy worker_scope on couples as restrictive for select to ampara_worker using (
  exists (select 1 from push_subscriptions s where s.couple_id = couples.id)
);
drop policy if exists worker_read on events;
create policy worker_read on events for select to ampara_worker using (true);
drop policy if exists worker_scope on events;
create policy worker_scope on events as restrictive for select to ampara_worker using (
  not deleted and exists (select 1 from push_subscriptions s where s.couple_id = events.couple_id and (events.owner_id is null or s.partner_id = events.owner_id))
);
drop policy if exists worker_read on transactions;
create policy worker_read on transactions for select to ampara_worker using (true);
drop policy if exists worker_scope on transactions;
create policy worker_scope on transactions as restrictive for select to ampara_worker using (
  not deleted and status = 'PREDICTED_DASHED' and type = 'EXPENSE' and
  exists (select 1 from push_subscriptions s where s.couple_id = transactions.couple_id and (transactions.scope = 'COUPLE' or s.partner_id = transactions.created_by))
);

-- =====================================================================
-- Iteração 24: Ideias, o segundo cérebro (ADR-0001 a 0004 e ADR-0009; docs/08-ideias-segundo-cerebro.md)
-- =====================================================================
-- Tudo aqui é PRIVADO de quem escreveu, inclusive no Casal: o par não lê, não altera e não cria em nome
-- de ninguém. O worker de lembretes não recebe permissão nenhuma nestas tabelas.
-- Estrutura fixa: Área (catálogo por pessoa) > Assunto > Ideia > Anotação, mais a Captura bruta.
-- Os limites de texto e os vocabulários repetem src/domain/ideas.ts.

-- Áreas: uma linha por pessoa e área. id = '<pessoa>:<chave>' (ex.: 'A:saude'), repetido entre espaços.
create table if not exists idea_areas (
  id text not null check (id ~ '^[AB]:[a-z0-9-]{1,40}$'),
  couple_id text not null references couples (id) on delete cascade,
  owner_id text not null check (owner_id in ('A', 'B')),
  name text not null check (char_length(name) between 1 and 40),
  hidden boolean not null default false,
  sort_order integer not null default 0 check (sort_order between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (couple_id, id),
  check (split_part(id, ':', 1) = owner_id)
);

create table if not exists idea_topics (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  owner_id text not null check (owner_id in ('A', 'B')),
  area_id text not null,
  name text not null check (char_length(name) between 1 and 40),
  firm boolean not null default false,
  archived boolean not null default false,
  origin text not null check (origin in ('IA', 'PESSOA')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  check (split_part(area_id, ':', 1) = owner_id)
);

create table if not exists ideas (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  owner_id text not null check (owner_id in ('A', 'B')),
  topic_id uuid not null,
  title text not null check (char_length(title) between 1 and 80),
  summary text not null default '' check (char_length(summary) <= 300),
  nature text not null check (nature in ('PLANO', 'DESEJO', 'PREOCUPACAO', 'PERGUNTA', 'OBSERVACAO', 'REFLEXAO')),
  state text not null default 'SOLTA' check (state in ('SOLTA', 'AMADURECENDO', 'VIROU_ACAO', 'GUARDADA')),
  needs_review boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

-- Captura: o que a pessoa soltou de uma vez, imutável (só muda o status da organização)
create table if not exists idea_captures (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  owner_id text not null check (owner_id in ('A', 'B')),
  text text not null check (char_length(text) between 1 and 8000),
  source text not null check (source in ('TEXTO', 'VOZ')),
  status text not null default 'PENDENTE' check (status in ('PENDENTE', 'ORGANIZADA', 'CAIXA')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

-- Anotação: trecho literal de uma captura. idea_id nulo = Caixa de entrada.
create table if not exists idea_notes (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  owner_id text not null check (owner_id in ('A', 'B')),
  capture_id uuid not null,
  idea_id uuid,
  text text not null check (char_length(text) between 1 and 4000),
  start_pos integer check (start_pos >= 0),
  end_pos integer check (end_pos >= 0),
  needs_review boolean not null default false,
  inbox_reason text check (inbox_reason is null or char_length(inbox_reason) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  check ((start_pos is null) = (end_pos is null) and (end_pos is null or end_pos > start_pos))
);

create table if not exists idea_links (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  owner_id text not null check (owner_id in ('A', 'B')),
  from_idea_id uuid not null,
  to_idea_id uuid not null,
  type text not null check (type in ('RELACIONA', 'DEPENDE_DE', 'PARTE_DE', 'CONTRADIZ', 'EVOLUI_DE')),
  reason text not null check (char_length(reason) between 1 and 200),
  origin text not null check (origin in ('IA', 'PESSOA')),
  state text not null default 'SUGERIDA' check (state in ('SUGERIDA', 'CONFIRMADA', 'RECUSADA')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  check (from_idea_id <> to_idea_id)
);

-- Concretizar: a ideia virou tarefa ou compromisso (a ideia continua existindo)
create table if not exists idea_actions (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  owner_id text not null check (owner_id in ('A', 'B')),
  idea_id uuid not null,
  target_type text not null check (target_type in ('TASK', 'EVENT')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

-- Registro de cada organização feita pela IA: auditoria, "Por que aqui?" e Desfazer
create table if not exists idea_ai_log (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  owner_id text not null check (owner_id in ('A', 'B')),
  capture_id uuid not null,
  provider text not null check (char_length(provider) between 1 and 40),
  model text not null default '' check (char_length(model) <= 80),
  prompt_version text not null check (prompt_version ~ '^organizador@[0-9]+$'),
  result jsonb not null default '{}'::jsonb,
  undone boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

-- Conversas com a IA na barra do PC (ADR-0013): privadas de quem conversou; "Extrair" vira uma captura
create table if not exists idea_conversations (
  id uuid primary key,
  couple_id text not null references couples (id) on delete cascade,
  owner_id text not null check (owner_id in ('A', 'B')),
  title text not null default '' check (char_length(title) <= 80),
  messages jsonb not null default '[]'::jsonb check (jsonb_typeof(messages) = 'array' and jsonb_array_length(messages) <= 80),
  extracted_capture_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

do $$
declare t text;
begin
  foreach t in array array['idea_areas','idea_topics','ideas','idea_captures','idea_notes','idea_links','idea_actions','idea_ai_log','idea_conversations'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create index if not exists %I on %I (couple_id, updated_at)', 'idx_' || t || '_pull', t);
    -- privado de quem escreveu: política por comando, nunca "for all" (regra 11 do AGENTS.md)
    execute format('drop policy if exists %I on %I', t || '_read', t);
    execute format('create policy %I on %I for select using (couple_id = my_couple_id() and owner_id = my_partner_id())', t || '_read', t);
    execute format('drop policy if exists %I on %I', t || '_insert', t);
    execute format('create policy %I on %I for insert with check (couple_id = my_couple_id() and owner_id = my_partner_id())', t || '_insert', t);
    execute format('drop policy if exists %I on %I', t || '_update', t);
    execute format('create policy %I on %I for update using (couple_id = my_couple_id() and owner_id = my_partner_id()) with check (couple_id = my_couple_id() and owner_id = my_partner_id())', t || '_update', t);
    execute format('drop policy if exists %I on %I', t || '_delete', t);
    execute format('create policy %I on %I for delete using (couple_id = my_couple_id() and owner_id = my_partner_id())', t || '_delete', t);
    -- cursor do pull e "a versão mais nova vence" (keep < synced: keep_newest roda antes)
    execute format('alter table %I add column if not exists synced_at timestamptz not null default clock_timestamp()', t);
    execute format('drop trigger if exists trg_%I_synced on %I', t, t);
    execute format('create trigger trg_%I_synced before insert or update on %I for each row execute function touch_synced_at()', t, t);
    execute format('drop trigger if exists trg_%I_keep on %I', t, t);
    execute format('create trigger trg_%I_keep before update on %I for each row execute function keep_newest()', t, t);
  end loop;
end $$;
