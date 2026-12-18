-- Adrian Motos: bucket público para exibir fotos dos produtos.
-- Upload permitido somente para usuários autenticados.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

 drop policy if exists "Fotos de produtos visíveis publicamente" on storage.objects;
create policy "Fotos de produtos visíveis publicamente"
on storage.objects for select
to public
using (bucket_id = 'product-images');

drop policy if exists "Usuários autenticados enviam fotos de produtos" on storage.objects;
create policy "Usuários autenticados enviam fotos de produtos"
on storage.objects for insert
to authenticated
with check (bucket_id = 'product-images');

alter table public.parts add column if not exists image_url text;
