-- ADRIAN MOTOS — MIGRAÇÃO DE INTEGRIDADE E SEGURANÇA
-- Execute no SQL Editor do Supabase depois de exportar um backup.
-- Não apaga nem corrige automaticamente os 9 movimentos órfãos já identificados.

begin;

-- 1) Preserva vendas canceladas no histórico (vendas antigas viram concluídas).
alter table public.sales
  add column if not exists status text not null default 'concluida';

alter table public.sales drop constraint if exists sales_status_check;
alter table public.sales
  add constraint sales_status_check check (status in ('concluida', 'cancelada'));

-- 2) O saldo é atualizado apenas por movimentos novos.
-- Impede estoque negativo, inclusive quando duas sessões tentam vender a última
-- unidade ao mesmo tempo. Movimentos órfãos antigos são preservados para conciliação.
create or replace function public.aplicar_movimento()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  update public.parts
     set stock = stock + new.delta,
         updated_at = now()
   where id = new.part_id
     and stock + new.delta >= 0;

  if not found and exists (select 1 from public.parts where id = new.part_id) then
    raise exception 'Estoque insuficiente para a peça %.', new.part_id;
  end if;

  -- Se a peça ainda não existe, mantém compatibilidade com carga histórica:
  -- o fullUpload envia movimentos antes das peças e grava o saldo final depois.
  -- A aplicação agora bloqueia exclusão de peças com histórico.
  return new;
end;
$$;

drop trigger if exists movimento_atualiza_saldo on public.movements;
create trigger movimento_atualiza_saldo
  after insert on public.movements
  for each row execute function public.aplicar_movimento();

-- 3) Remove todas as políticas antigas conhecidas, inclusive loja_* que o
-- script anterior deixava ativas. Mantém acesso apenas para usuários logados.
-- IMPORTANTE: enquanto não existir tabela de lojas/perfis, usuários autenticados
-- continuam compartilhando os mesmos dados desta única loja.
do $$
declare p record;
begin
  for p in
    select policyname, tablename
      from pg_policies
     where schemaname = 'public'
       and tablename in ('parts', 'sales', 'movements')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end;
$$;

alter table public.parts enable row level security;
alter table public.sales enable row level security;
alter table public.movements enable row level security;

create policy parts_authenticated_all on public.parts
  for all to authenticated using (true) with check (true);
create policy sales_authenticated_all on public.sales
  for all to authenticated using (true) with check (true);
create policy movements_authenticated_all on public.movements
  for all to authenticated using (true) with check (true);

revoke all on public.parts, public.sales, public.movements from anon;
revoke truncate on public.parts, public.sales, public.movements from authenticated;
grant select, insert, update, delete on public.parts, public.sales, public.movements to authenticated;

commit;

-- 4) Diagnóstico pós-migração. Os registros órfãos preexistentes precisam ser
-- conciliados manualmente antes de criar uma FK; não exclua sem conferir o histórico.
select m.id, m.part_id, m.delta, m.reason, m.ref
from public.movements m
left join public.parts p on p.id = m.part_id
where p.id is null
order by m.at;
