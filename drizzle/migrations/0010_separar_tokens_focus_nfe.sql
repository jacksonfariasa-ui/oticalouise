ALTER TABLE public.fiscal_config
  ADD COLUMN token_homologacao text NOT NULL DEFAULT '',
  ADD COLUMN token_producao text NOT NULL DEFAULT '';