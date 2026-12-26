import { expect, it } from "vitest";
import { lerAplicacoes, textoAplicacoes } from "./aplicacoes";

it("lê marca, modelo e anos e devolve o mesmo texto", () => {
  const texto = "Honda CG 160 2016-2024\nBiz 125 2019\nTitan 150";
  const lista = lerAplicacoes(texto);
  expect(lista[0]).toEqual({ make: "Honda", model: "CG 160", yearFrom: 2016, yearTo: 2024 });
  expect(textoAplicacoes(lista).join("\n")).toBe(texto);
});
