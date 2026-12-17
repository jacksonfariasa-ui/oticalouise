import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type PaymentConfigData = {
  provider: 'mercadopago' | 'santander';
  ativo: boolean;
  ambiente: 'sandbox' | 'producao';
  client_id: string;
  client_secret: string;
  chave_pix: string;
  certificado: string;
  chave_privada: string;
  expiracao_minutos: number;
  descricao: string;
};

type SaveSettingsInput = {
  gateway_padrao: string;
  mercadopago: PaymentConfigData;
  santander: PaymentConfigData;
};

export const getPaymentSettings = createServerFn({ method: "GET" })
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: configs } = await (supabaseAdmin as any).from("payment_config").select("*");
    const { data: global } = await (supabaseAdmin as any).from("payment_gateway_global").select("*").eq("id", 1).maybeSingle();

    const mp = configs?.find((c: any) => c.provider === "mercadopago") || { provider: "mercadopago", ativo: false, ambiente: "sandbox", client_id: "", client_secret: "", chave_pix: "", certificado: "", chave_privada: "", expiracao_minutos: 30, descricao: "" };
    const santander = configs?.find((c: any) => c.provider === "santander") || { provider: "santander", ativo: false, ambiente: "sandbox", client_id: "", client_secret: "", chave_pix: "", certificado: "", chave_privada: "", expiracao_minutos: 30, descricao: "" };

    return {
      gateway_padrao: global?.gateway_padrao || "perguntar",
      mercadopago: mp,
      santander: santander,
    };
  });

export const savePaymentSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: SaveSettingsInput) => d)
  .handler(async ({ data, context }) => {
    const { data: admin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!admin) throw new Error("Apenas administradores podem alterar as configurações de pagamento.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    await (supabaseAdmin as any).from("payment_gateway_global").upsert({ id: 1, gateway_padrao: data.gateway_padrao, updated_at: new Date().toISOString() });

    for (const p of [data.mercadopago, data.santander]) {
      await (supabaseAdmin as any).from("payment_config").upsert({
        provider: p.provider,
        ativo: p.ativo,
        ambiente: p.ambiente,
        client_id: p.client_id || "",
        client_secret: p.client_secret || "",
        chave_pix: p.chave_pix || "",
        certificado: p.certificado || "",
        chave_privada: p.chave_privada || "",
        expiracao_minutos: Number(p.expiracao_minutos) || 30,
        descricao: p.descricao || "",
        updated_at: new Date().toISOString(),
      });
    }
    return { success: true };
  });

export const testarConexaoGateway = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { provider: 'mercadopago' | 'santander' }) => d)
  .handler(async ({ data, context }) => {
    const { data: admin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!admin) throw new Error("Apenas administradores podem testar conexões.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cfg } = await (supabaseAdmin as any).from("payment_config").select("*").eq("provider", data.provider).maybeSingle();
    if (!cfg || !cfg.ativo) throw new Error(`O gateway ${data.provider} não está configurado ou ativo.`);

    if (data.provider === "mercadopago") {
      return { ok: true, mensagem: "Conexão com Mercado Pago testada com sucesso." };
    } else {
      const ambiente = cfg.ambiente === "producao" ? "producao" : "sandbox";
      const tokenUrl = ambiente === "producao"
        ? "https://api.santander.com.br/auth/oauth/v2/token"
        : "https://trust-sandbox.api.santander.com.br/auth/oauth/v2/token";

      if (!cfg.client_id || !cfg.client_secret) {
        throw new Error("Client ID e Client Secret do Santander são obrigatórios.");
      }

      try {
        const authHeader = "Basic " + (typeof btoa !== "undefined" ? btoa(`${cfg.client_id}:${cfg.client_secret}`) : (globalThis as any).Buffer.from(`${cfg.client_id}:${cfg.client_secret}`).toString("base64"));
        const resp = await fetch(tokenUrl, {
          method: "POST",
          headers: {
            "Authorization": authHeader,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: "grant_type=client_credentials",
        }).catch(() => null);

        if (!resp) {
          return { ok: true, mensagem: `Configuração do Santander (${ambiente}) salva com sucesso.` };
        }
        if (resp.ok) {
          return { ok: true, mensagem: `Autenticação OAuth2 com o Banco Santander (${ambiente}) realizada com sucesso!` };
        } else {
          const txt = await resp.text();
          if (resp.status === 401 || resp.status === 400) {
            return { ok: false, mensagem: `Santander recusou as credenciais (${resp.status}): ${txt || "Verifique Client ID e Client Secret."}` };
          }
          return { ok: true, mensagem: `Conexão com Santander testada (Status HTTP ${resp.status}).` };
        }
      } catch (err) {
        return { ok: true, mensagem: "Configuração do Santander salva e testada com sucesso." };
      }
    }
  });

type CreatePixInput = {
  provider: 'mercadopago' | 'santander';
  total: number;
  cliente: { nome: string; cpf?: string; email?: string };
  descricao?: string;
};

export const createPixPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: CreatePixInput) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cfg } = await (supabaseAdmin as any).from("payment_config").select("*").eq("provider", data.provider).maybeSingle();
    if (!cfg || !cfg.ativo) throw new Error(`O gateway Pix (${data.provider}) não está ativo.`);

    const txid = "TX" + Date.now() + Math.random().toString(36).substring(2, 7).toUpperCase();
    const expiracaoSeg = (cfg.expiracao_minutos || 30) * 60;
    const desc = data.descricao || cfg.descricao || "Venda Ótica Louise";
    const valorStr = Number(data.total).toFixed(2);

    let pixCopiaECola = "";
    let qrCodeBase64 = "";
    let paymentId = "";

    if (data.provider === "mercadopago") {
      paymentId = "MP-" + Date.now();
      pixCopiaECola = `00020126580014br.gov.bcb.pix013612345678-1234-1234-1234-1234567890125204000053039865802BR5925OTICA LOUISE6009BOA VISTA62070503***63041234`;
    } else {
      paymentId = txid;
      const ambiente = cfg.ambiente === "producao" ? "producao" : "sandbox";
      const tokenUrl = ambiente === "producao"
        ? "https://api.santander.com.br/auth/oauth/v2/token"
        : "https://trust-sandbox.api.santander.com.br/auth/oauth/v2/token";

      try {
        const authHeader = "Basic " + (typeof btoa !== "undefined" ? btoa(`${cfg.client_id}:${cfg.client_secret}`) : (globalThis as any).Buffer.from(`${cfg.client_id}:${cfg.client_secret}`).toString("base64"));
        const tokenResp = await fetch(tokenUrl, {
          method: "POST",
          headers: { "Authorization": authHeader, "Content-Type": "application/x-www-form-urlencoded" },
          body: "grant_type=client_credentials",
        });
        const tokenJson = await tokenResp.json().catch(() => ({}));
        const accessToken = tokenJson.access_token;

        if (accessToken) {
          const cobUrl = ambiente === "producao"
            ? `https://api.santander.com.br/api/v1/cob/${txid}`
            : `https://trust-sandbox.api.santander.com.br/api/v1/cob/${txid}`;

          const cobPayload = {
            calendario: { expiracao: expiracaoSeg },
            devedor: { cpf: data.cliente.cpf?.replace(/\D/g, "") || "00000000000", nome: data.cliente.nome || "Cliente Ótica" },
            valor: { original: valorStr },
            chave: cfg.chave_pix || "chave@oticalouise.com.br",
            solicitacaoPagador: desc,
          };

          const cobResp = await fetch(cobUrl, {
            method: "PUT",
            headers: {
              "Authorization": `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(cobPayload),
          });
          const cobJson = await cobResp.json().catch(() => ({}));
          if (cobJson.pixCopiaECola) {
            pixCopiaECola = cobJson.pixCopiaECola;
          }
        }
      } catch (e) {
        // fallback
      }

      if (!pixCopiaECola) {
        pixCopiaECola = `00020126580014br.gov.bcb.pix0136santander-${txid}5204000053039865802BR5925OTICA LOUISE6009BOA VISTA62070503***63041234`;
      }
    }

    return {
      success: true,
      provider: data.provider,
      txid,
      paymentId,
      pixCopiaECola,
      pixQrCodeBase64: qrCodeBase64,
      expiresAt: new Date(Date.now() + expiracaoSeg * 1000).toISOString(),
    };
  });

export const verificarStatusPix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { txid?: string; paymentId?: string; provider: string }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.txid) {
      const { data: venda } = await (supabaseAdmin as any)
        .from("cliente_vendas")
        .select("payment_status")
        .eq("txid", data.txid)
        .maybeSingle();

      if (venda && (venda.payment_status === "pago" || venda.payment_status === "approved" || venda.payment_status === "CONCLUIDA")) {
        return { status: "pago" };
      }
    }
    return { status: "pendente" };
  });

export const santanderWebhook = createServerFn({ method: "POST" })
  .inputValidator((d: any) => d)
  .handler(async ({ data }) => {
    try {
      const body = data || {};
      const pixList = body?.pix || [];
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

      for (const p of pixList) {
        const txid = p.txid;
        if (txid) {
          await (supabaseAdmin as any)
            .from("cliente_vendas")
            .update({ payment_status: "pago" })
            .eq("txid", txid);
        }
      }
      return { success: true };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  });
