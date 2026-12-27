package com.pedro.ledger.infrastructure.openfinance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ConnectedCardBillsTest {

  @Test
  void usesBankTotalsAndExplicitInvoiceLinksAndCachesTheResult() {
    var store = mock(OpenFinanceImportStore.class);
    var client = mock(PluggyClient.class);
    var item = UUID.randomUUID();
    var account = UUID.randomUUID();
    var card = UUID.randomUUID();
    var cutoff = LocalDate.parse("2026-10-01");
    var today = LocalDate.parse("2026-11-22");
    var now = Instant.parse("2026-11-22T12:00:00Z");
    var selection = new OpenFinanceInitialImport.Selection("Nubank", item, account);
    when(store.linkedBanks()).thenReturn(List.of(new OpenFinanceImportStore.LinkedBank(
        UUID.randomUUID(), selection, cutoff)));
    when(client.listCreditCards(item)).thenReturn(List.of(
        new PluggyClient.CreditAccount(card, "CREDIT_CARD", "BRL",
            new BigDecimal("35.00"), new PluggyClient.CreditData("2026-12-12"))));
    var payment = new PluggyClient.BillPayment("payment", "2026-11-12T00:00:00Z",
        new BigDecimal("50.00"), "BRL");
    when(client.listCardBills(card)).thenReturn(List.of(
        new PluggyClient.CardBill("previous", "2026-09-12", null, BigDecimal.TEN, "BRL", List.of()),
        new PluggyClient.CardBill("current", "2026-11-12T00:00:00", "2026-11-05",
            new BigDecimal("50.00"), "BRL", List.of(payment))));
    var assigned = new PluggyClient.Transaction("purchase", card, "Compra", now, "BRL", BigDecimal.TEN,
        null, "DEBIT", "POSTED", null, new PluggyClient.CardTransactionMetadata("current", 1, 2, null, null));
    var pending = new PluggyClient.Transaction("pending", card, "Pendente", now, "BRL", BigDecimal.TEN,
        null, "DEBIT", "PENDING");
    var unbilled = new PluggyClient.Transaction("subscription", card, "Assinatura", now, "BRL",
        BigDecimal.TEN, null, "DEBIT", "POSTED", "PAGAMENTO", null);
    var pendingBilled = new PluggyClient.Transaction("pending-billed", card, "Mensalidade", now, "BRL",
        BigDecimal.TEN, null, "DEBIT", "PENDING", null,
        new PluggyClient.CardTransactionMetadata("current", 1, 1, null, null));
    var billPayment = new PluggyClient.Transaction("bill-payment", card, "Pagamento", now, "BRL",
        BigDecimal.TEN, null, "DEBIT", "POSTED", "PAGAMENTO_FATURA", null);
    var future = new PluggyClient.Transaction("future", card, "Parcela futura", now.plusSeconds(86400), "BRL",
        BigDecimal.TEN, null, "DEBIT", "PENDING");
    var page = new PluggyClient.TransactionPage(
        List.of(assigned, pending, unbilled, pendingBilled, billPayment, future), "?after=next");
    when(client.listTransactions(card, cutoff, today.plusMonths(6))).thenReturn(page);
    when(client.nextPage(page)).thenReturn(new PluggyClient.TransactionPage(List.of(assigned), null));

    var service = new ConnectedCardBills(store, Clock.fixed(now, ZoneOffset.UTC), client);

    assertThat(service.findAll()).singleElement().satisfies(result -> {
      assertThat(result.bankName()).isEqualTo("Nubank");
      assertThat(result.nextDueDate()).isEqualTo("2026-12-12");
      assertThat(result.openBalance()).isEqualByComparingTo("35.00");
      assertThat(result.purchases()).extracting(ConnectedCardBills.Entry::id)
          .containsExactlyInAnyOrder("purchase", "pending", "subscription", "pending-billed");
      assertThat(result.bills()).singleElement().satisfies(bill -> {
        assertThat(bill.dueDate()).isEqualTo("2026-11-12");
        assertThat(bill.total()).isEqualByComparingTo("50.00");
        assertThat(bill.payments()).singleElement()
            .satisfies(entry -> assertThat(entry.amount()).isEqualByComparingTo("50.00"));
        assertThat(bill.entries()).extracting(ConnectedCardBills.Entry::id)
            .containsExactly("purchase", "pending-billed");
        assertThat(bill.entries()).extracting(ConnectedCardBills.Entry::subscriptionEligible)
            .containsExactly(false, true);
      });
    });
    assertThat(service.confirmedCharges().get(card))
        .extracting(ConnectedCardBills.Entry::id).containsExactly("subscription");
    verify(client).listCardBills(card);

    when(client.listCreditCards(item)).thenReturn(List.of(
        new PluggyClient.CreditAccount(card, "CREDIT_CARD", "BRL",
            new BigDecimal("35.00"), new PluggyClient.CreditData("2026-11-12"))));
    var sameDueDate = new ConnectedCardBills(store, Clock.fixed(now, ZoneOffset.UTC), client);
    assertThat(sameDueDate.findAll()).singleElement().satisfies(result -> {
      assertThat(result.nextDueDate()).isNull();
      assertThat(result.openBalance()).isEqualByComparingTo("35.00");
    });
  }

  @Test
  void convertsForeignChargesToTheCardCurrencyEverywhere() {
    var store = mock(OpenFinanceImportStore.class);
    var client = mock(PluggyClient.class);
    var item = UUID.randomUUID();
    var card = UUID.randomUUID();
    var cutoff = LocalDate.parse("2026-10-01");
    var today = LocalDate.parse("2026-11-22");
    var now = Instant.parse("2026-11-22T12:00:00Z");
    when(store.linkedBanks()).thenReturn(List.of(new OpenFinanceImportStore.LinkedBank(UUID.randomUUID(),
        new OpenFinanceInitialImport.Selection("Banco", item, UUID.randomUUID()), cutoff)));
    when(client.listCreditCards(item)).thenReturn(List.of(
        new PluggyClient.CreditAccount(card, "CREDIT_CARD", "BRL", BigDecimal.TEN, null)));
    when(client.listCardBills(card)).thenReturn(List.of(new PluggyClient.CardBill(
        "current", "2026-11-26", "2026-11-19", new BigDecimal("55.10"), "BRL", List.of())));
    when(client.listTransactions(card, cutoff, today.plusMonths(6))).thenReturn(new PluggyClient.TransactionPage(List.of(
        foreign("billed", card, now, "10.00", "55.10", "POSTED", "current"),
        foreign("unbilled", card, now, "20.00", "110.20", "PENDING", null),
        foreign("unconverted", card, now, "7.00", null, "POSTED", "current")), null));
    var service = new ConnectedCardBills(store, Clock.fixed(now, ZoneOffset.UTC), client);

    var result = service.findAll().getFirst();

    assertThat(result.purchases()).extracting(ConnectedCardBillsTest::money)
        .containsExactlyInAnyOrder("billed 55.10 BRL", "unbilled 110.20 BRL", "unconverted 7.00 USD");
    assertThat(result.bills().getFirst().entries()).extracting(ConnectedCardBillsTest::money)
        .containsExactly("billed 55.10 BRL", "unconverted 7.00 USD");
    assertThat(service.confirmedCharges().get(card)).extracting(ConnectedCardBillsTest::money)
        .containsExactly("billed 55.10 BRL", "unconverted 7.00 USD");
    assertThat(result.expenses()).extracting(e -> e.id() + " " + e.amount() + " " + e.currency())
        .containsExactly("billed 55.10 BRL", "unbilled 110.20 BRL", "unconverted 7.00 USD");
    assertThat(result.forecasts()).singleElement()
        .satisfies(forecast -> assertThat(forecast.total()).isEqualByComparingTo("110.20"));
  }

  private static String money(ConnectedCardBills.Entry entry) {
    return entry.id() + " " + entry.amount() + " " + entry.currency();
  }

  private static PluggyClient.Transaction foreign(String id, UUID card, Instant date, String amount,
      String converted, String status, String billId) {
    return new PluggyClient.Transaction(id, card, id, date, "USD", new BigDecimal(amount),
        converted == null ? null : new BigDecimal(converted), "DEBIT", status, null,
        new PluggyClient.CardTransactionMetadata(billId, 1, 1, null, "SINGLE"));
  }
}
