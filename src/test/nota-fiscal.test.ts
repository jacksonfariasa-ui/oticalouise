import { describe, expect, it } from "vitest";
import { autenticacaoFocus, codigoPagamento, focusBaseUrl, pendencias, tokenDoAmbiente, validarNota } from "@/lib/nota-fiscal";
import { canAccess } from "@/lib/permissions";

const item = [{ codigo: "A", descricao: "Armação", qtd: 1, preco: 300 }];
describe("notas fiscais", () => {
  it("NF-e exige CPF/CNPJ do cliente", () => expect(validarNota("nfe", { nome: "Ana", doc: "" }, item)).not.toBeNull());
  it("NFC-e aceita consumidor sem CPF", () => expect(validarNota("nfce", { nome: "", doc: "" }, item)).toBeNull());
  it("NFC-e exige CSC", () => expect(pendencias({ ambiente: "homologacao", token_homologacao: "t", cnpj: "12345678000190", razao_social: "X", inscricao_estadual: "1" }, "nfce")).toContain("Código CSC da Sefaz"));
  it("exige o token do ambiente selecionado", () => expect(pendencias({ ambiente: "producao", token_homologacao: "teste", token_producao: "" }, "nfce")).toContain("Token de produção da Focus NFe"));
  it("usa credenciais diferentes em homologação e produção", () => {
    const cfg = { token_homologacao: "token-teste", token_producao: "token-oficial" };
    expect(tokenDoAmbiente(cfg, "homologacao")).toBe("token-teste");
    expect(tokenDoAmbiente(cfg, "producao")).toBe("token-oficial");
  });
  it("limpa o token e monta Basic Auth com senha vazia", () => expect(autenticacaoFocus("  token-teste  ")).toBe("Basic " + btoa("token-teste:")));
  it("seleciona o host correto por ambiente", () => {
    expect(focusBaseUrl("homologacao")).toBe("https://homologacao.focusnfe.com.br");
    expect(focusBaseUrl("producao")).toBe("https://api.focusnfe.com.br");
  });
  it("Pix vira código 17", () => expect(codigoPagamento("Pix")).toBe("17"));
  it("vendedor pode emitir nota", () => expect(canAccess("vendedor", "notas-fiscais")).toBe(true));
  it("técnico não pode emitir nota", () => expect(canAccess("tecnico", "notas-fiscais")).toBe(false));
});
