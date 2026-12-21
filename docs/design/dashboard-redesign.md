# Redesenho do Dashboard

Primeira etapa do redesenho visual do frontend do Finora. O Dashboard serve de
piloto: as decisões tomadas aqui (cores, tipografia, espaçamento e componentes)
viram a base das demais telas.

## Problemas que motivam a mudança

- Não há escala tipográfica: 26 tamanhos de fonte diferentes, a maioria entre 9 e 13 px.
- Os raios de borda variam sem critério (mais de 15 valores).
- A fonte declarada em `global.css` (Spline Sans) não é carregada; o texto usa a fonte do aparelho.
- Os tokens de cor estão duplicados entre `constants/mobile-theme.ts` e `components/desktop/desktop-theme.ts`.
- O Dashboard repete o mesmo cartão branco para tudo, inclusive cartão dentro de cartão em "Faturas de cartão".
- A dívida de cartão aparece em verde, a mesma cor usada para receitas.

## Etapas

1. Propostas visuais do Dashboard (mobile e desktop) para escolha.
2. Tokens únicos de cor, tipografia, raio e espaçamento, compartilhados por mobile e desktop.
3. Fonte carregada com `expo-font` e números tabulares nos valores.
4. Componentes base usados pelo Dashboard.
5. Dashboard mobile e desktop reconstruídos com os tokens e componentes.

## O que não muda

Cálculos, saldos, regras de Open Finance e o contrato com a API. A mudança é
apenas de apresentação.

## Propostas visuais

Protótipos estáticos em `docs/design/dashboard-proposals/` (abra no navegador;
abaixo de 1000 px mostram o layout mobile). Os dados são fictícios.

- **A, verde:** mantém o verde, fonte Instrument Sans, saldo em destaque sem caixa e listas simples.
- **B, azul:** azul-tinta com IBM Plex Sans, faixa de saldo com barra de quanto saiu do que entrou.
- **C, escuro:** tema escuro com Figtree e a agenda "Próximos 30 dias", que junta faturas e fixos com o saldo previsto.

Nas três, "Transações" vira "Extrato" e "Assinaturas" vira "Fixos".
