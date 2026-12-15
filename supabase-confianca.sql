-- O banco passa a calcular o saldo. Rode uma única vez no SQL Editor.
create or replace function public.aplicar_movimento() returns trigger
language plpgsql set search_path = public as $$
begin
  update parts set stock = stock + new.delta, updated_at = now() where id = new.part_id;
  return new;
end $$;

drop trigger if exists movimento_atualiza_saldo on public.movements;
create trigger movimento_atualiza_saldo after insert on public.movements
  for each row execute function public.aplicar_movimento();

-- limpa regras repetidas ou abertas demais
do $$
declare t text;
begin
  foreach t in array array['parts','sales','movements'] loop
    execute format('drop policy if exists %I on public.%I', 'acesso_liberado_' || t, t);
    execute format('drop policy if exists %I on public.%I', 'auth_all_' || t, t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke truncate on public.%I from authenticated', t);
  end loop;
end $$;
