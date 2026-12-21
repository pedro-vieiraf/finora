package com.pedro.ledger.infrastructure.openfinance;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.List;

/** Spending on a connected card: purchases are positive and refunds are negative. */
public final class ConnectedCardExpenses {

  private ConnectedCardExpenses() {}

  static List<Expense> from(
      Collection<PluggyClient.Transaction> transactions, String cardCurrency, LocalDate today
  ) {
    return transactions.stream()
        .filter(transaction -> isRefund(transaction, today) || ConnectedCardBills.isPurchase(transaction, today))
        .map(transaction -> toExpense(transaction, cardCurrency))
        .filter(expense -> !utcDate(expense.date()).isAfter(today))
        .toList();
  }

  private static boolean isRefund(PluggyClient.Transaction transaction, LocalDate today) {
    return "CREDIT".equals(transaction.type()) && "ESTORNO".equals(transaction.operationType())
        && ConnectedCardBills.isEffective(transaction, today);
  }

  private static Expense toExpense(PluggyClient.Transaction transaction, String cardCurrency) {
    String currency = transaction.currencyCode() == null ? cardCurrency : transaction.currencyCode();
    BigDecimal amount = transaction.amount().abs();
    if (cardCurrency != null && !cardCurrency.equals(currency) && transaction.amountInAccountCurrency() != null) {
      amount = transaction.amountInAccountCurrency().abs();
      currency = cardCurrency;
    }
    return new Expense(transaction.id(), expenseDate(transaction), transaction.description(),
        "CREDIT".equals(transaction.type()) ? amount.negate() : amount, currency);
  }

  /** Some banks date every installment at the purchase; those are moved to the installment's own month. */
  private static Instant expenseDate(PluggyClient.Transaction transaction) {
    var metadata = transaction.creditCardMetadata();
    if (metadata == null || metadata.purchaseDate() == null || metadata.installmentNumber() == null
        || metadata.installmentNumber() <= 1
        || !YearMonth.from(utcDate(transaction.date()))
            .equals(YearMonth.from(ConnectedCardBills.bankDate(metadata.purchaseDate())))) {
      return transaction.date();
    }
    return transaction.date().atOffset(ZoneOffset.UTC).plusMonths(metadata.installmentNumber() - 1L).toInstant();
  }

  private static LocalDate utcDate(Instant date) {
    return date.atOffset(ZoneOffset.UTC).toLocalDate();
  }

  public record Expense(String id, Instant date, String description, BigDecimal amount, String currency) {}
}
