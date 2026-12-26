-- Corta na hora o acesso de quem foi bloqueado. Rode depois do supabase-perfis.sql.
create or replace function public.conta_ativa() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from auth.users
     where id = auth.uid() and (banned_until is null or banned_until < now())) $$;

do $$
declare t text;
begin
  foreach t in array array['parts', 'sales', 'movements'] loop
    execute format('drop policy if exists conta_ativa on public.%I', t);
    execute format('create policy conta_ativa on public.%I as restrictive for all to authenticated
      using (public.conta_ativa()) with check (public.conta_ativa())', t);
  end loop;
end $$;
