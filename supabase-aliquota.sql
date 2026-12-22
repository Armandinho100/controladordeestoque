-- Adrian Motos: alíquota individual por produto. Pode executar novamente sem erro.
ALTER TABLE public.parts ADD COLUMN IF NOT EXISTS tax_rate numeric(5,2) NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'parts_tax_rate_range') THEN
    ALTER TABLE public.parts ADD CONSTRAINT parts_tax_rate_range
      CHECK (tax_rate IS NULL OR (tax_rate >= 0 AND tax_rate <= 100));
  END IF;
END $$;
