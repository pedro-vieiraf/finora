package com.pedro.ledger.infrastructure.openfinance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
class TrackedSubscriptionsIntegrationTest {

  @Container
  static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17");

  private final UUID card = UUID.randomUUID();
  private final ConnectedCardBills bills = mock(ConnectedCardBills.class);
  private JdbcTemplate jdbc;
  private TrackedSubscriptions subscriptions;

  @BeforeEach
  void createTable() throws Exception {
    jdbc = new JdbcTemplate(new DriverManagerDataSource(
        postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword()));
    var schema = new ClassPathResource("schema.sql").getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
    int start = schema.indexOf("CREATE TABLE IF NOT EXISTS open_finance_tracked_subscriptions");
    jdbc.execute(schema.substring(start, schema.indexOf(";", start)));
    jdbc.update("DELETE FROM open_finance_tracked_subscriptions");
    subscriptions = new TrackedSubscriptions(jdbc, bills,
        Clock.fixed(Instant.parse("2026-12-26T12:00:00Z"), ZoneOffset.UTC));
    insert("USD", "20.00");
  }

  @Test
  void movesASubscriptionSavedInAForeignCurrencyToTheConvertedCharge() {
    when(bills.confirmedCharges()).thenReturn(Map.of(card, List.of(converted())))
        .thenThrow(new IllegalStateException("Provider unavailable"));

    assertConverted(subscriptions.findAll());
    assertConverted(subscriptions.findAll());
  }

  @Test
  void doesNotTrackTheSameCardMerchantTwiceWhenTheSavedCurrencyIsForeign() {
    when(bills.findAll()).thenReturn(List.of(new ConnectedCardBills.Card(card, "Cartão", null, "BRL",
        null, null, List.of(), List.of(), List.of(converted()), List.of())));
    when(bills.confirmedCharges()).thenReturn(Map.of());

    subscriptions.trackCard(card, "charge");

    assertConverted(subscriptions.findAll());
  }

  @Test
  void keepsWorkingWhenBothCurrenciesWereAlreadySaved() {
    insert("BRL", "100.00");
    when(bills.confirmedCharges()).thenReturn(Map.of(card, List.of(converted())));

    assertThat(subscriptions.findAll()).hasSize(2);
    assertThat(jdbc.queryForList("SELECT currency FROM open_finance_tracked_subscriptions", String.class))
        .containsExactlyInAnyOrder("USD", "BRL");
  }

  private static void assertConverted(List<TrackedSubscriptions.Subscription> found) {
    assertThat(found).singleElement().satisfies(item -> {
      assertThat(item.currency()).isEqualTo("BRL");
      assertThat(item.amount()).isEqualByComparingTo("110.20");
    });
  }

  private static ConnectedCardBills.Entry converted() {
    return new ConnectedCardBills.Entry("charge", Instant.parse("2026-12-20T12:00:00Z"), "Assinatura",
        "DEBIT", new BigDecimal("110.20"), "BRL", 1, 1, true);
  }

  private void insert(String currency, String amount) {
    jdbc.update("""
        INSERT INTO open_finance_tracked_subscriptions
        VALUES (?, 'CARD', ?, 'Assinatura', 'ASSINATURA', ?, 20, ?, DATE '2026-12-20', 'Cartão')
        """, UUID.randomUUID(), card, currency, new BigDecimal(amount));
  }
}
