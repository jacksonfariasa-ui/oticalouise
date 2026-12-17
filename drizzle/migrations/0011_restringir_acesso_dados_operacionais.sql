-- Only approved staff may read or change customer records.
DROP POLICY IF EXISTS "Equipe lê clientes" ON public.clientes;
CREATE POLICY "Equipe lê clientes"
ON public.clientes FOR SELECT TO authenticated
USING (
  public.has_role((select auth.uid()), 'admin')
  OR public.has_role((select auth.uid()), 'gerente')
  OR public.has_role((select auth.uid()), 'vendedor')
);

DROP POLICY IF EXISTS "Equipe cria clientes" ON public.clientes;
CREATE POLICY "Equipe cria clientes"
ON public.clientes FOR INSERT TO authenticated
WITH CHECK (
  public.has_role((select auth.uid()), 'admin')
  OR public.has_role((select auth.uid()), 'gerente')
  OR public.has_role((select auth.uid()), 'vendedor')
);

DROP POLICY IF EXISTS "Equipe edita clientes" ON public.clientes;
CREATE POLICY "Equipe edita clientes"
ON public.clientes FOR UPDATE TO authenticated
USING (
  public.has_role((select auth.uid()), 'admin')
  OR public.has_role((select auth.uid()), 'gerente')
  OR public.has_role((select auth.uid()), 'vendedor')
)
WITH CHECK (
  public.has_role((select auth.uid()), 'admin')
  OR public.has_role((select auth.uid()), 'gerente')
  OR public.has_role((select auth.uid()), 'vendedor')
);

-- Managers can review all sales; other staff can only read their own.
DROP POLICY IF EXISTS "Equipe lê vendas" ON public.cliente_vendas;
CREATE POLICY "Equipe lê vendas"
ON public.cliente_vendas FOR SELECT TO authenticated
USING (
  public.has_role((select auth.uid()), 'admin')
  OR public.has_role((select auth.uid()), 'gerente')
  OR created_by = (select auth.uid())
);

DROP POLICY IF EXISTS "Equipe registra vendas" ON public.cliente_vendas;
CREATE POLICY "Equipe registra vendas"
ON public.cliente_vendas FOR INSERT TO authenticated
WITH CHECK (
  (
    public.has_role((select auth.uid()), 'admin')
    OR public.has_role((select auth.uid()), 'gerente')
    OR public.has_role((select auth.uid()), 'vendedor')
  )
  AND created_by IS NOT NULL
  AND created_by = (select auth.uid())
);

CREATE INDEX IF NOT EXISTS cliente_vendas_created_by_created_at_idx
ON public.cliente_vendas (created_by, created_at DESC);

-- Managers can review all invoices; other staff can only read their own.
DROP POLICY IF EXISTS "equipe le notas" ON public.notas_fiscais;
CREATE POLICY "equipe le notas"
ON public.notas_fiscais FOR SELECT TO authenticated
USING (
  public.has_role((select auth.uid()), 'admin')
  OR public.has_role((select auth.uid()), 'gerente')
  OR created_by = (select auth.uid())
);

CREATE INDEX IF NOT EXISTS notas_fiscais_created_by_created_at_idx
ON public.notas_fiscais (created_by, created_at DESC);

-- Shared JSON lists are restricted by the staff role and the list being accessed.
CREATE OR REPLACE FUNCTION public.pode_acessar_dados_salvos(_chave text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    public.has_role((select auth.uid()), 'admin')
    OR public.has_role((select auth.uid()), 'gerente')
    OR (
      public.has_role((select auth.uid()), 'vendedor')
      AND (
        _chave LIKE 'lentes:%'
        OR _chave = ANY (ARRAY[
          'atividades',
          'produtos',
          'promocoes',
          'filiais:dados',
          'modulo:Orçamentos',
          'modulo:Ordens de Serviço (O.S.)',
          'modulo:Vendas',
          'modulo:Pedidos',
          'modulo:Painel Estratégico',
          'modulo:Cashback',
          'modulo:Boleto Fácil',
          'modulo:Agenda',
          'modulo:Plug Chat',
          'modulo:Pupilômetro Virtual',
          'modulo:Análise de Crédito',
          'modulo:Vitrine Online',
          'modulo:Venda Mais',
          'modulo:Fluxo de caixa',
          'modulo:Contas a receber'
        ])
      )
    )
    OR (
      public.has_role((select auth.uid()), 'tecnico')
      AND (
        _chave LIKE 'lentes:%'
        OR _chave = ANY (ARRAY[
          'atividades',
          'produtos',
          'modulo:Ordens de Serviço (O.S.)',
          'modulo:Pedidos',
          'modulo:Etapas O.S.',
          'modulo:Agenda',
          'modulo:Validade de produtos',
          'modulo:Produtos abaixo do mínimo'
        ])
      )
    )
$$;

REVOKE ALL ON FUNCTION public.pode_acessar_dados_salvos(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.pode_acessar_dados_salvos(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Equipe lê dados" ON public.dados_salvos;
CREATE POLICY "Equipe lê dados"
ON public.dados_salvos FOR SELECT TO authenticated
USING ((select public.pode_acessar_dados_salvos(chave)));

DROP POLICY IF EXISTS "Equipe cria dados" ON public.dados_salvos;
CREATE POLICY "Equipe cria dados"
ON public.dados_salvos FOR INSERT TO authenticated
WITH CHECK ((select public.pode_acessar_dados_salvos(chave)));

DROP POLICY IF EXISTS "Equipe edita dados" ON public.dados_salvos;
CREATE POLICY "Equipe edita dados"
ON public.dados_salvos FOR UPDATE TO authenticated
USING ((select public.pode_acessar_dados_salvos(chave)))
WITH CHECK ((select public.pode_acessar_dados_salvos(chave)));

-- Branch contact details are internal to approved staff.
DROP POLICY IF EXISTS "Equipe lê filiais" ON public.filiais_info;
CREATE POLICY "Equipe lê filiais"
ON public.filiais_info FOR SELECT TO authenticated
USING (
  public.has_role((select auth.uid()), 'admin')
  OR public.has_role((select auth.uid()), 'gerente')
  OR public.has_role((select auth.uid()), 'vendedor')
  OR public.has_role((select auth.uid()), 'tecnico')
);

-- Keep only branding public; administrative contact fields require a staff role.
DROP POLICY IF EXISTS "Todos leem config" ON public.empresa_config;
CREATE POLICY "Equipe lê config"
ON public.empresa_config FOR SELECT TO authenticated
USING (
  public.has_role((select auth.uid()), 'admin')
  OR public.has_role((select auth.uid()), 'gerente')
  OR public.has_role((select auth.uid()), 'vendedor')
  OR public.has_role((select auth.uid()), 'tecnico')
);

REVOKE SELECT ON public.empresa_config FROM anon;

CREATE OR REPLACE VIEW public.empresa_config_publica
WITH (security_invoker = false)
AS
SELECT id, nome, slogan, logo_url, cor_primaria
FROM public.empresa_config
WHERE id = 1;

COMMENT ON VIEW public.empresa_config_publica IS 'Identidade visual pública; nunca incluir contatos, CNPJ, endereço ou outros dados administrativos.';
GRANT SELECT ON public.empresa_config_publica TO anon, authenticated;
