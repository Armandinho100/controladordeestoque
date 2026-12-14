# [NOME DO APP]: estoque e balcão para lojas de auto peças

App web instalável (PWA) para celular e PC, só para uso da loja. TypeScript, React e Vite.
Paleta A (Oficina Moderna), com modo escuro automático.

## Como rodar

```bash
npm install
npm run dev      # desenvolvimento em http://localhost:5173
npm test         # testes da busca, do estoque e da venda casada
npm run build    # confere os tipos e gera a pasta dist/ (inclui o modo offline)
npm run preview  # serve o build de produção
```

## O que já funciona

- **Balcão:** busca única por nome, marca, veículo, ano, código interno, OEM e código de barras.
  Tolera erro de digitação ("patilha gol 2010") e acento. Carrinho, formas de pagamento, baixa de estoque
  ao finalizar (tudo ou nada) e sugestão de venda casada. Atalhos: `/` busca, `F4` finaliza,
  leitor USB de código de barras adiciona o item com Enter quando só há um resultado.
- **Estoque:** painel de saldos (em falta, abaixo do mínimo, valor em estoque), filtro e margem por peça.
- **Contar:** inventário por código de barras ou nome, com diferença destacada e ajuste registrado.
- **Celular:** menu inferior, resultados em cartões, botões de 44 px ou mais.
- **Offline:** o app abre sem internet e guarda os dados no aparelho.

## Estrutura

```
src/domain/   regras puras e testadas: busca, estoque, venda, venda casada, dados de exemplo
src/store.ts  estado do app, gravado em localStorage
src/screens/  Balcão, Estoque, Contar
src/styles.css  tokens da Paleta A
```

## Limitações desta primeira versão

- Os dados são **de exemplo** (`src/domain/seed.ts`). Códigos, marcas e compatibilidade por veículo
  são ilustrativos e não servem como catálogo real.
- Os dados ficam só no aparelho. Não há servidor, login, perfis (vendedor, estoquista, dono) nem
  sincronização entre celular e PC. Isso é o próximo grande passo.
- A leitura de código de barras pela câmera ainda não existe; funciona com leitor USB ou digitação.
- Não emite nota fiscal nem importa XML de NF-e.
- Cadastro, edição e exclusão de peças ainda não têm tela.

## Próximos passos sugeridos

1. Servidor Node.js + PostgreSQL, com login e perfis de acesso.
2. Sincronização com fila offline e resolução de conflito de saldo.
3. Cadastro de peças e entrada de mercadoria (com importação de XML da NF-e).
4. Leitura de código de barras pela câmera.
5. Painel do dono e sugestão de compra.
