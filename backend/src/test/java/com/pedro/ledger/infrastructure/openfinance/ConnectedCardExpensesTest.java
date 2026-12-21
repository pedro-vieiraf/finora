package com.pedro.ledger.infrastructure.openfinance;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ConnectedCardExpensesTest {

  private static final LocalDate TODAY = LocalDate.parse("2026-12-21");

  @Test
  void countsPurchasesAndSubtractsRefundsButIgnoresPaymentsAndOtherCredits() {
    var expenses = ConnectedCardExpenses.from(List.of(
        entry("purchase", "2026-12-03", "100.00", "DEBIT", null, null),
        entry("refund", "2026-12-10", "-30.00", "CREDIT", "ESTORNO", null),
        entry("payment", "2026-12-05", "-500.00", "CREDIT", "PAGAMENTO", null),
        entry("built-payment", "2026-12-05", "500.00", "DEBIT", "PAGAMENTO_FATURA", null),
        entry("unknown-credit", "2026-12-06", "-9.00", "CREDIT", null, null),
        entry("future", "2026-12-22", "8.00", "DEBIT", null, null)), "BRL", TODAY);

    assertThat(expenses).extracting(ConnectedCardExpenses.Expense::id)
        .containsExactlyInAnyOrder("purchase", "refund");
    assertThat(total(expenses)).isEqualByComparingTo("70.00");
  }

  @Test
  void movesInstallmentsDatedAtThePurchaseToTheirOwnMonth() {
    var expenses = ConnectedCardExpenses.from(List.of(
        installment("first", "2026-11-08", 1, "2026-11-08"),
        installment("second", "2026-11-08", 2, "2026-11-08"),
        installment("third-is-future", "2026-11-08", 3, "2026-11-08"),
        installment("already-monthly", "2026-12-08", 2, "2026-11-08"),
        installment("unknown-purchase-date", "2026-11-08", 2, null)), "BRL", TODAY);

    assertThat(expenses).extracting(expense -> expense.id() + " " + expense.date().toString().substring(0, 7))
        .containsExactlyInAnyOrder("first 2026-11", "second 2026-12", "already-monthly 2026-12",
            "unknown-purchase-date 2026-11");
  }

  @Test
  void usesTheCardCurrencyForForeignPurchases() {
    var foreign = new PluggyClient.Transaction("foreign", UUID.randomUUID(), "Loja",
        Instant.parse("2026-12-03T12:00:00Z"), "USD", new BigDecimal("10.00"), new BigDecimal("55.10"),
        "DEBIT", "POSTED");

    assertThat(ConnectedCardExpenses.from(List.of(foreign), "BRL", TODAY)).singleElement().satisfies(expense -> {
      assertThat(expense.amount()).isEqualByComparingTo("55.10");
      assertThat(expense.currency()).isEqualTo("BRL");
    });
  }

  private static BigDecimal total(List<ConnectedCardExpenses.Expense> expenses) {
    return expenses.stream().map(ConnectedCardExpenses.Expense::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
  }

  private static PluggyClient.Transaction installment(String id, String date, int number, String purchaseDate) {
    return entry(id, date, "200.00", "DEBIT", null,
        new PluggyClient.CardTransactionMetadata(null, number, 6, null, "INSTALLMENT", purchaseDate));
  }

  private static PluggyClient.Transaction entry(String id, String date, String amount, String type,
      String operation, PluggyClient.CardTransactionMetadata metadata) {
    return new PluggyClient.Transaction(id, UUID.randomUUID(), id, Instant.parse(date + "T12:00:00Z"), "BRL",
        new BigDecimal(amount), null, type, "POSTED", operation, metadata);
  }
}
