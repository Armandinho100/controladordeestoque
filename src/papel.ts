// Por enquanto todo usuário logado é o dono. Quando houver perfis no Supabase (dono e balconista),
// é só ler o papel aqui: as telas já escondem os números do dono de quem não for dono.
export const useDono = () => true;
