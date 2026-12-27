package com.example.data

import com.example.ui.BankWireDetails
import java.math.BigInteger

/**
 * Pure (Android-free) rules for the saved payout destination and its funding status.
 *
 * "Destination" = the one bank account that owner payouts are sent to.
 * "Funding"     = whether Stripe has available balance in the payout currency.
 */

enum class PayoutDestinationState { READY, NEEDS_ATTENTION }

enum class PayoutFundingState { FUNDED, UNFUNDED, UNKNOWN }

data class PayoutDestinationCheck(
    val state: PayoutDestinationState,
    /** Human-readable problems, empty when [state] is READY. */
    val issues: List<String>,
    /** Masked account for display, e.g. "•••• 2146". Empty if no account number. */
    val maskedAccount: String
)

data class PayoutFundingCheck(
    val state: PayoutFundingState,
    val currencyCode: String,
    val availableMajor: Double
)

object PayoutDestinationRules {

    private const val MIN_IBAN_LENGTH = 15
    private const val MAX_IBAN_LENGTH = 34

    /** Removes spaces and dashes, uppercases. "nl43 ingb 0006 3721 46" -> "NL43INGB0006372146". */
    fun normalizeAccount(raw: String): String =
        raw.filterNot { it == ' ' || it == '-' }.uppercase()

    /**
     * Validates an IBAN with the ISO 13616 mod-97 check.
     * Returns false for anything that is not an IBAN (for example a plain US account number).
     */
    fun isValidIban(raw: String): Boolean {
        val iban = normalizeAccount(raw)
        if (iban.length < MIN_IBAN_LENGTH || iban.length > MAX_IBAN_LENGTH) return false
        if (!iban.take(2).all { it in 'A'..'Z' }) return false
        if (!iban.substring(2, 4).all { it in '0'..'9' }) return false
        if (!iban.all { it in 'A'..'Z' || it in '0'..'9' }) return false

        val rearranged = iban.substring(4) + iban.substring(0, 4)
        val numeric = buildString {
            for (c in rearranged) {
                if (c in 'A'..'Z') append(c - 'A' + 10) else append(c)
            }
        }
        return BigInteger(numeric).mod(BigInteger.valueOf(97)) == BigInteger.ONE
    }

    /** Shows only the last four characters, so the full account never appears in the UI summary. */
    fun maskAccount(raw: String): String {
        val clean = normalizeAccount(raw)
        if (clean.isEmpty()) return ""
        return if (clean.length <= 4) "••••" else "•••• ${clean.takeLast(4)}"
    }

    /** Checks the saved bank-wire destination. Only fields needed for a payout are required. */
    fun checkDestination(details: BankWireDetails): PayoutDestinationCheck {
        val issues = buildList {
            if (details.accountHolderName.isBlank()) add("Add the account holder name.")
            if (details.bankName.isBlank()) add("Add the bank name.")
            if (details.accountNumberOrIban.isBlank()) {
                add("Add an IBAN.")
            } else if (!isValidIban(details.accountNumberOrIban)) {
                add("The IBAN is not valid. Check for typos.")
            }
        }
        return PayoutDestinationCheck(
            state = if (issues.isEmpty()) PayoutDestinationState.READY else PayoutDestinationState.NEEDS_ATTENTION,
            issues = issues,
            maskedAccount = maskAccount(details.accountNumberOrIban)
        )
    }

    /**
     * Funding is UNFUNDED when Stripe has no available balance in [currencyCode].
     * [balances] are the Stripe available balances, or empty if they have not loaded yet.
     */
    fun checkFunding(
        balances: List<StripeCurrencyBalance>,
        currencyCode: String,
        balancesLoaded: Boolean
    ): PayoutFundingCheck {
        val code = currencyCode.trim().uppercase()
        if (!balancesLoaded) {
            return PayoutFundingCheck(PayoutFundingState.UNKNOWN, code, 0.0)
        }
        val available = balances
            .filter { it.currencyCode.equals(code, ignoreCase = true) }
            .sumOf { it.majorAmount }
        return PayoutFundingCheck(
            state = if (available > 0.0) PayoutFundingState.FUNDED else PayoutFundingState.UNFUNDED,
            currencyCode = code,
            availableMajor = available
        )
    }
}
