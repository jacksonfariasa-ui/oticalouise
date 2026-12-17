import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { QrCode, Save, PlugZap, Eye, EyeOff, Copy, Check, ShieldCheck } from "lucide-react";
import { registrarAtividade } from "@/lib/atividades";
import { getPaymentSettings, savePaymentSettings, testarConexaoGateway } from "@/lib/payment.functions";
import { toast } from "sonner";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function PaymentConfig() {
  const getSettings = useServerFn(getPaymentSettings);
  const saveSettings = useServerFn(savePaymentSettings);
  const testConn = useServerFn(testarConexaoGateway);

  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [testando, setTestando] = useState<string | null>(null);
  const [showSecretSantander, setShowSecretSantander] = useState(false);
  const [showSecretMP, setShowSecretMP] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const [gatewayPadrao, setGatewayPadrao] = useState("perguntar");
  const [santander, setSantander] = useState({
    provider: "santander" as const,
    ativo: false,
    ambiente: "sandbox" as "sandbox" | "producao",
    client_id: "",
    client_secret: "",
    chave_pix: "",
    certificado: "",
    chave_privada: "",
    expiracao_minutos: 30,
    descricao: "Venda Ótica Louise",
  });
  const [mercadopago, setMercadopago] = useState({
    provider: "mercadopago" as const,
    ativo: true,
    ambiente: "sandbox" as "sandbox" | "producao",
    client_id: "",
    client_secret: "",
    chave_pix: "",
    certificado: "",
    chave_privada: "",
    expiracao_minutos: 30,
    descricao: "Venda Ótica Louise",
  });

  useEffect(() => {
    getSettings()
      .then((res) => {
        if (res) {
          setGatewayPadrao(res.gateway_padrao || "perguntar");
          if (res.santander) setSantander(res.santander as any);
          if (res.mercadopago) setMercadopago(res.mercadopago as any);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const webhookUrl = `${window.location.origin}/api/webhook/santander`;

  async function salvar() {
    setSalvando(true);
    try {
      await saveSettings({ data: { gateway_padrao: gatewayPadrao, mercadopago, santander } });
      registrarAtividade("Pagamentos: atualizou as configurações de gateways Pix");
      toast.success("Configurações de Pix salvas com sucesso!");
    } catch (e) {
      toast.error((e as Error).message || "Erro ao salvar configurações.");
    } finally {
      setSalvando(false);
    }
  }

  async function testar(provider: 'mercadopago' | 'santander') {
    setTestando(provider);
    try {
      const res = await testConn({ data: { provider } });
      if (res.ok) {
        toast.success(res.mensagem);
      } else {
        toast.error(res.mensagem);
      }
    } catch (e) {
      toast.error((e as Error).message || "Erro ao testar conexão.");
    } finally {
      setTestando(null);
    }
  }

  if (loading) {
    return <section className="rounded-xl border bg-card p-5 text-muted-foreground">Carregando configurações de pagamento…</section>;
  }

  return (
    <section className="rounded-xl border bg-card p-5">
      <div className="mb-2 flex items-center gap-2">
        <QrCode className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-bold">Pagamentos via Pix (QR Code Dinâmico)</h2>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">Configure os gateways Pix (Mercado Pago e Banco Santander) e escolha qual utilizar no PDV.</p>

      <div className="mb-6 rounded-lg border p-4 bg-background">
        <Label className="text-sm font-semibold">Gateway Pix Padrão</Label>
        <p className="text-xs text-muted-foreground mb-2">Qual gateway selecionar automaticamente na tela de finalização de venda.</p>
        <select
          className="w-full max-w-sm rounded-md border bg-background px-3 py-2 text-sm"
          value={gatewayPadrao}
          onChange={(e) => setGatewayPadrao(e.target.value)}
        >
          <option value="perguntar">Perguntar na finalização (quando houver múltiplos)</option>
          <option value="mercadopago">Mercado Pago</option>
          <option value="santander">Banco Santander</option>
        </select>
      </div>

      <Tabs defaultValue="santander" className="space-y-4">
        <TabsList className="grid w-full grid-cols-2 lg:w-[400px]">
          <TabsTrigger value="santander" className="flex items-center gap-2">
            Banco Santander {santander.ativo && <span className="h-2 w-2 rounded-full bg-primary" />}
          </TabsTrigger>
          <TabsTrigger value="mercadopago" className="flex items-center gap-2">
            Mercado Pago {mercadopago.ativo && <span className="h-2 w-2 rounded-full bg-primary" />}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="santander" className="space-y-4 rounded-lg border p-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-base">Ativar Pix (Banco Santander)</h3>
              <p className="text-xs text-muted-foreground">Integração oficial via API Pix do Banco Central com mTLS e OAuth2.</p>
            </div>
            <Switch
              checked={santander.ativo}
              onCheckedChange={(checked) => setSantander({ ...santander, ativo: checked })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 pt-2">
            <div>
              <Label className="text-xs font-medium">Ambiente</Label>
              <select
                className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={santander.ambiente}
                onChange={(e) => setSantander({ ...santander, ambiente: e.target.value as any })}
              >
                <option value="sandbox">Sandbox (Testes)</option>
                <option value="producao">Produção (Oficial)</option>
              </select>
            </div>
            <div>
              <Label className="text-xs font-medium">Chave Pix no Santander</Label>
              <Input
                placeholder="CPF, CNPJ, E-mail, Telefone ou Chave Aleatória"
                value={santander.chave_pix}
                onChange={(e) => setSantander({ ...santander, chave_pix: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs font-medium">Client ID</Label>
              <Input
                placeholder="Client ID fornecido pelo Santander"
                value={santander.client_id}
                onChange={(e) => setSantander({ ...santander, client_id: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs font-medium">Client Secret</Label>
              <div className="relative mt-1">
                <Input
                  type={showSecretSantander ? "text" : "password"}
                  placeholder="Client Secret"
                  value={santander.client_secret}
                  onChange={(e) => setSantander({ ...santander, client_secret: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setShowSecretSantander(!showSecretSantander)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showSecretSantander ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs font-medium">Certificado Digital A1 / mTLS (.pem ou .crt)</Label>
              <Textarea
                placeholder="Cole o conteúdo do certificado PEM/CRT ou chave pública mTLS"
                rows={3}
                value={santander.certificado}
                onChange={(e) => setSantander({ ...santander, certificado: e.target.value })}
                className="mt-1 font-mono text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs font-medium">Chave Privada mTLS (.key)</Label>
              <Textarea
                placeholder="Cole o conteúdo da chave privada .key exigida pelo mTLS do Santander"
                rows={3}
                value={santander.chave_privada}
                onChange={(e) => setSantander({ ...santander, chave_privada: e.target.value })}
                className="mt-1 font-mono text-xs"
              />
            </div>
            <div>
              <Label className="text-xs font-medium">Expiração do QR Code (minutos)</Label>
              <Input
                type="number"
                min={5}
                max={1440}
                value={santander.expiracao_minutos}
                onChange={(e) => setSantander({ ...santander, expiracao_minutos: Number(e.target.value) || 30 })}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs font-medium">Descrição padrão da cobrança</Label>
              <Input
                value={santander.descricao}
                onChange={(e) => setSantander({ ...santander, descricao: e.target.value })}
                className="mt-1"
              />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs font-medium">URL de Webhook do Santander</Label>
              <div className="mt-1 flex items-center gap-2">
                <Input readOnly value={webhookUrl} className="font-mono text-xs bg-muted" />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(webhookUrl);
                    setCopiado(true);
                    setTimeout(() => setCopiado(false), 2000);
                    toast.success("URL de webhook copiada!");
                  }}
                >
                  {copiado ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
                  <span className="ml-1">Copiar</span>
                </Button>
              </div>
              <span className="mt-1 block text-[11px] text-muted-foreground">Cadastre esta URL no painel do desenvolvedor Santander para receber notificações instantâneas de pagamento.</span>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={testando === "santander"}
              onClick={() => testar("santander")}
            >
              <PlugZap className="mr-2 h-4 w-4" />
              {testando === "santander" ? "Testando…" : "Testar Conexão (Gerar Token OAuth)"}
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="mercadopago" className="space-y-4 rounded-lg border p-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-base">Ativar Pix (Mercado Pago)</h3>
              <p className="text-xs text-muted-foreground">Integração via API de Pagamentos Pix do Mercado Pago.</p>
            </div>
            <Switch
              checked={mercadopago.ativo}
              onCheckedChange={(checked) => setMercadopago({ ...mercadopago, ativo: checked })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 pt-2">
            <div>
              <Label className="text-xs font-medium">Ambiente</Label>
              <select
                className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={mercadopago.ambiente}
                onChange={(e) => setMercadopago({ ...mercadopago, ambiente: e.target.value as any })}
              >
                <option value="sandbox">Sandbox (Testes)</option>
                <option value="producao">Produção (Oficial)</option>
              </select>
            </div>
            <div>
              <Label className="text-xs font-medium">Access Token / Credencial</Label>
              <div className="relative mt-1">
                <Input
                  type={showSecretMP ? "text" : "password"}
                  placeholder="APP_USR-..."
                  value={mercadopago.client_secret}
                  onChange={(e) => setMercadopago({ ...mercadopago, client_secret: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setShowSecretMP(!showSecretMP)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showSecretMP ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <Label className="text-xs font-medium">Expiração (minutos)</Label>
              <Input
                type="number"
                min={5}
                value={mercadopago.expiracao_minutos}
                onChange={(e) => setMercadopago({ ...mercadopago, expiracao_minutos: Number(e.target.value) || 30 })}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs font-medium">Descrição padrão</Label>
              <Input
                value={mercadopago.descricao}
                onChange={(e) => setMercadopago({ ...mercadopago, descricao: e.target.value })}
                className="mt-1"
              />
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={testando === "mercadopago"}
              onClick={() => testar("mercadopago")}
            >
              <PlugZap className="mr-2 h-4 w-4" />
              {testando === "mercadopago" ? "Testando…" : "Testar Conexão Mercado Pago"}
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      <div className="mt-6 flex items-center gap-3 border-t pt-4">
        <Button disabled={salvando} onClick={salvar}>
          <Save className="mr-2 h-4 w-4" />
          {salvando ? "Salvando…" : "Salvar Configurações Pix"}
        </Button>
      </div>
    </section>
  );
}
