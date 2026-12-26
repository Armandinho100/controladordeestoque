-- Perfis de dono e balconista. Troque o e-mail e rode o arquivo inteiro no SQL Editor.
do $$
declare email_dono text := 'EMAIL_DO_DONO';
begin
  if not exists (select 1 from auth.users where lower(email) = lower(email_dono)) then
    raise exception 'Nenhum usuário com o e-mail %', email_dono;
  end if;
  update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('role', case when lower(email) = lower(email_dono) then 'dono' else 'balconista' end);
end $$;

create or replace function public.e_dono() returns boolean language sql stable as
$$ select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'dono' $$;

-- a venda do balconista precisa continuar baixando o estoque
alter function public.aplicar_movimento() security definer;

do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
    where schemaname = 'public' and tablename in ('parts', 'sales', 'movements') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

create policy ler_parts on public.parts for select to authenticated using (true);
create policy dono_parts on public.parts for all to authenticated using (public.e_dono()) with check (public.e_dono());

create policy ler_sales on public.sales for select to authenticated using (true);
create policy vender on public.sales for insert to authenticated with check (status = 'concluida' or public.e_dono());
create policy reenviar on public.sales for update to authenticated
  using (status = 'concluida' or public.e_dono()) with check (status = 'concluida' or public.e_dono());
create policy dono_apaga_sales on public.sales for delete to authenticated using (public.e_dono());

create policy ler_movements on public.movements for select to authenticated using (true);
create policy baixa_venda on public.movements for insert to authenticated
  with check ((reason = 'venda' and delta < 0) or public.e_dono());
create policy dono_movements on public.movements for delete to authenticated using (public.e_dono());

-- fotos: só o dono envia e apaga
drop policy if exists "Usuários autenticados enviam fotos de produtos" on storage.objects;
create policy "Usuários autenticados enviam fotos de produtos" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.e_dono());
drop policy if exists "Usuários autenticados apagam fotos de produtos" on storage.objects;
create policy "Usuários autenticados apagam fotos de produtos" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.e_dono());

notify pgrst, 'reload schema';
