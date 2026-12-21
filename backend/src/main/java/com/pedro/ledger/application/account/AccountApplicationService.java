package com.pedro.ledger.application.account;

import com.pedro.ledger.domain.account.Account;
import com.pedro.ledger.domain.account.AccountNotFoundException;
import com.pedro.ledger.domain.account.AccountRepository;
import com.pedro.ledger.domain.account.AccountType;
import com.pedro.ledger.domain.money.Money;
import com.pedro.ledger.domain.recurrence.RecurrenceRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Currency;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Application service responsible for account use cases.
 */
@Service
public class AccountApplicationService {

  private final AccountRepository accountRepository;

  private final RecurrenceRepository recurrenceRepository;

  private final Clock clock;

  /**
   * Creates an account application service.
   *
   * @param accountRepository repository used to persist and retrieve accounts
   * @param recurrenceRepository repository of the account recurrences
   * @param clock clock that defines the current date
   */
  public AccountApplicationService(
      AccountRepository accountRepository,
      RecurrenceRepository recurrenceRepository,
      Clock clock
  ) {
    this.accountRepository = accountRepository;
    this.recurrenceRepository = recurrenceRepository;
    this.clock = clock;
  }

  /**
   * Creates a new account.
   *
   * @param name account name
   * @param type account type
   * @param openingBalance initial account balance
   * @param currency account currency code
   * @return the created account
   */
  public Account create(
      String name,
      AccountType type,
      BigDecimal openingBalance,
      String currency
  ) {
    Currency accountCurrency = currency == null
        ? Currency.getInstance("BRL")
        : Currency.getInstance(currency);

    Money balance = Money.of(
        openingBalance,
        accountCurrency
    );

    Account account = Account.open(
        name,
        type,
        balance
    );

    return accountRepository.save(account);
  }

  /**
   * Finds an account by its identifier.
   *
   * @param id account identifier
   * @return an Optional containing the account if found
   */
  public Optional<Account> findById(UUID id) {
    return accountRepository.findById(id);
  }

  /**
   * Finds all accounts.
   *
   * @return a list containing all accounts
   */
  public List<Account> findAll() {
    return accountRepository.findAll();
  }

  /**
   * Updates an account's editable information.
   *
   * @param id account identifier
   * @param name new account name, or null to keep the current name
   * @param type new account type, or null to keep the current type
   * @return the updated account
   */
  @Transactional
  public Account update(UUID id, String name, AccountType type) {
    Account account = accountRepository.findByIdForUpdate(id)
        .orElseThrow(() ->
            new AccountNotFoundException("Account not found")
        );

    if (name != null) {
      account.rename(name);
    }

    if (type != null) {
      account.changeType(type);
    }

    return accountRepository.save(account);
  }

  /**
   * Deactivates an account.
   *
   * @param id account identifier
   */
  @Transactional
  public void deactivate(UUID id) {
    Account account = accountRepository.findByIdForUpdate(id)
        .orElseThrow(() ->
            new AccountNotFoundException("Account not found")
        );

    account.deactivate();

    accountRepository.save(account);
  }

  /**
   * Deletes an inactive account.
   *
   * <p>The account is kept in storage only so historical transactions can
   * reference it; it is hidden from listings and can no longer be used or
   * reactivated.
   *
   * @param id account identifier
   */
  @Transactional
  public void delete(UUID id) {
    Account account = accountRepository.findByIdForUpdate(id)
        .orElseThrow(() ->
            new AccountNotFoundException("Account not found")
        );

    account.delete();

    accountRepository.save(account);
  }

  /**
   * Activates an inactive account.
   *
   * <p>Recurrences of the account that fell due while it was inactive are
   * skipped, so reactivation does not post past occurrences at once.
   *
   * @param id account identifier
   * @return the activated account
   */
  @Transactional
  public Account activate(UUID id) {
    Account account = accountRepository.findByIdForUpdate(id)
        .orElseThrow(() ->
            new AccountNotFoundException("Account not found")
        );

    account.activate();

    LocalDate today = LocalDate.now(clock);
    recurrenceRepository.findAll().stream()
        .filter(recurrence -> recurrence.getAccountId().equals(id))
        .filter(recurrence -> recurrence.skipOccurrencesBefore(today))
        .forEach(recurrenceRepository::save);

    return accountRepository.save(account);
  }
}
