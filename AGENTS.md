# AGENTS.md — Finora

## Projeto
- App pessoal de finanças do Pedro, usado de verdade com dados bancários reais via Open Finance (Pluggy). Também é portfólio: o repositório é público.
- Uso principal no Android, por APK instalado direto. A web, com layout desktop em `frontend/src/components/desktop`, também é mantida. Não há publicação em loja planejada.
- Backend: Java 21, Spring Boot, Maven e PostgreSQL. Frontend: React Native, Expo e TypeScript.
- Produção: API no Render e banco no Neon. Local: `docker compose up -d --build`.
- O README descreve funcionalidades, configuração, deploy e rotas. `docs/specification` é a visão original do produto, não o estado atual.

## Como trabalhar com o Pedro
- Converse em português, de forma direta. Pedro programa em Java: explique arquitetura e trade-offs antes dos detalhes.
- Antes de mudanças que afetem várias camadas, apresente em poucas linhas o problema, o fluxo e a escolha recomendada. Mudanças pequenas e claras podem ir direto, com um resumo do que mudou no final.
- Resolva o que foi pedido com a menor mudança completa, incluindo chamadores e testes afetados. Problemas fora do escopo: avise, não corrija.
- Siga a arquitetura e as convenções existentes. Dependência nova só com justificativa e aprovação.
- Ao concluir, diga o que mudou, quais verificações rodaram, com o resultado, e o que não foi testado. Nunca invente resultados.

## Git e PRs
- Não faça commit, push, PR, merge ou tag sem pedido. Um pedido de commit ou PR já autoriza os passos necessários para ele, como criar a branch e o `git add`. Merge e tag precisam de pedido próprio.
- Preserve alterações que você não fez. Comandos que descartam trabalho ou reescrevem histórico (`reset --hard`, `clean`, rebase, force push) exigem autorização explícita.
- Fluxo: a `develop` sai da `main`, e as branches de trabalho saem da `develop` atualizada e voltam para ela por PR. A `main` recebe só PRs da `develop`. Se a `develop` estiver atrás da `main`, avise antes de criar a branch.
- Use o tipo como prefixo da branch: `feat/nome`, `fix/nome`, `docs/nome`.
- Commits e títulos de PR em inglês, no padrão Conventional Commits, com escopo quando ajudar: `fix(backend): ...`.
- Não inclua linhas de coautoria de IA nem "Generated with" em commits e PRs.
- Em releases, atualize `version` e `versionCode` em `frontend/app.json` e a lista de versões do README.

## Segurança e dados
- Nunca leia, exponha ou modifique segredos, incluindo arquivos `.env` e `~/.config/finora`. Não coloque dados financeiros reais em testes, logs, commits ou PRs.
- Não execute mudanças de esquema nem comandos destrutivos no banco sem autorização explícita. Isso inclui `docker compose down -v`, que apaga o banco local.
- Não há ferramenta de migrations. Localmente, o Hibernate (`ddl-auto=update`) e o `schema.sql` atualizam o banco. No Neon, nada é automático: avise quando uma mudança exigir alterar o esquema em produção.

## Regras de domínio financeiro
- Use `BigDecimal` para valores monetários; não use `float` ou `double` para cálculos financeiros.
- O saldo atual da conta é a referência autoritativa.
- Compras no cartão de crédito são despesas, mas não reduzem o saldo da conta no momento da compra; o saldo é reduzido no pagamento da fatura.
- O pagamento da fatura quita a dívida e não é uma nova despesa. Isso vale também quando ele sai de uma conta que não está no Finora: a compra já contou.
- O uso principal é por Open Finance. Nos cartões conectados, os totais somam as compras, descontam os estornos e contam cada parcela no próprio mês. O débito bancário do pagamento continua visível no extrato, fora das despesas.
- O pagamento da fatura só é reconhecido automaticamente quando valor, data e descrição apontam um único débito. Em caso de dúvida, ele continua como despesa até a pessoa marcá-lo. A categoria escolhida pela pessoa sempre prevalece.
- "Pagar fatura" existe apenas para cartões manuais. As compras desses cartões ainda não entram nos totais do dashboard e de Transações.
- Débito e Pix reduzem o saldo da conta.
- Transações importadas do Open Finance são bloqueadas para edição manual; transações manuais podem ser editadas.
- Transferências para terceiros são despesas.
- Exclusões e cancelamentos devem respeitar o histórico/audit trail e as regras existentes para transações relacionadas a contas excluídas.
- Não altere essas regras de negócio por inferência. Se houver ambiguidade, apresente a dúvida antes de implementar.

## Arquitetura
- Backend em `backend/src/main/java/com/pedro/ledger`: regras e interfaces de repositório em `domain`, casos de uso em `application`, REST, persistência, agendamento e Pluggy em `infrastructure`.
- `Money` encapsula `BigDecimal` e moeda. `TransactionProcessor` aplica, ajusta e estorna efeitos no saldo. Operações que alteram saldo usam bloqueio pessimista da conta.
- Frontend em `frontend/src`: rotas em `app`, cliente HTTP e contratos em `services`, estado em `contexts`, cálculo e formatação em `utils`.
- `ConnectedCardExpenses` calcula os gastos dos cartões conectados, e `frontend/src/utils/card-spending.ts` é a regra única que os combina com o extrato. Não duplique esse cálculo.
- Leia `frontend/AGENTS.md` antes de alterar o frontend: ele cobre Expo e diretrizes visuais.
- Código e identificadores em inglês. Textos da interface em português.

## Verificação
Atualize ou crie testes para o comportamento alterado. Rode primeiro os mais específicos e, antes de concluir, a suíte da parte alterada:

```bash
# Backend, a partir de backend/ (requer Java 21 e Docker em execução)
mvn -B verify

# Frontend, a partir de frontend/
node --experimental-strip-types --test "src/**/*.test.ts"
npx tsc --noEmit
npm run lint
```

`npm test` roda só uma lista fixa de arquivos e deixa parte dos testes de fora. Se algo falhar por causa preexistente ou externa, mostre a evidência.
