package com.example

import com.example.data.PayoutDestinationRules
import com.example.data.StripeCurrencyBalance
import com.example.data.PayoutDestinationState
import com.example.data.PayoutFundingState
import com.example.ui.BankWireDetails
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PayoutDestinationReadinessTest {

    private val validDetails = BankWireDetails(
        bankName = "ING Bank N.V.",
        accountHolderName = "J.P. Westerveld",
        accountNumberOrIban = "NL43INGB0006372146",
        swiftBic = "INGBNL2A",
        country = "Netherlands"
    )

    @Test
    fun validIbanIsAccepted() {
        assertTrue(PayoutDestinationRules.isValidIban("NL43INGB0006372146"))
        assertTrue(PayoutDestinationRules.isValidIban("nl43 ingb 0006 3721 46"))
        assertTrue(PayoutDestinationRules.isValidIban("DE89370400440532013000"))
    }

    @Test
    fun ibanWithWrongCheckDigitsIsRejected() {
        assertFalse(PayoutDestinationRules.isValidIban("NL44INGB0006372146"))
        assertFalse(PayoutDestinationRules.isValidIban("DE89370400440532013001"))
    }

    @Test
    fun malformedIbanIsRejected() {
        assertFalse(PayoutDestinationRules.isValidIban(""))
        assertFalse(PayoutDestinationRules.isValidIban("12345678"))          // too short, no country code
        assertFalse(PayoutDestinationRules.isValidIban("NL43INGB000637214!")) // illegal character
        assertFalse(PayoutDestinationRules.isValidIban("1243INGB0006372146")) // digits where letters belong
        assertFalse(PayoutDestinationRules.isValidIban("NL43INGB0006372146000000000000000000")) // too long
    }

    @Test
    fun maskShowsOnlyLastFour() {
        assertEquals("•••• 2146", PayoutDestinationRules.maskAccount("NL43 INGB 0006 3721 46"))
        assertEquals("••••", PayoutDestinationRules.maskAccount("12"))
        assertEquals("", PayoutDestinationRules.maskAccount("   "))
    }

    @Test
    fun completeDestinationIsReady() {
        val check = PayoutDestinationRules.checkDestination(validDetails)
        assertEquals(PayoutDestinationState.READY, check.state)
        assertTrue(check.issues.isEmpty())
        assertEquals("•••• 2146", check.maskedAccount)
    }

    @Test
    fun missingFieldsAreReported() {
        val check = PayoutDestinationRules.checkDestination(
            validDetails.copy(accountHolderName = " ", bankName = "", accountNumberOrIban = "")
        )
        assertEquals(PayoutDestinationState.NEEDS_ATTENTION, check.state)
        assertEquals(3, check.issues.size)
        assertTrue(check.issues.contains("Add an IBAN."))
    }

    @Test
    fun invalidIbanNeedsAttention() {
        val check = PayoutDestinationRules.checkDestination(
            validDetails.copy(accountNumberOrIban = "NL44INGB0006372146")
        )
        assertEquals(PayoutDestinationState.NEEDS_ATTENTION, check.state)
        assertEquals(listOf("The IBAN is not valid. Check for typos."), check.issues)
    }

    @Test
    fun fundingIsFundedWhenAvailableBalancePositive() {
        val balances = listOf(
            StripeCurrencyBalance("EUR", 250.0, 25000L),
            StripeCurrencyBalance("USD", 0.0, 0L)
        )
        val check = PayoutDestinationRules.checkFunding(balances, "eur", balancesLoaded = true)
        assertEquals(PayoutFundingState.FUNDED, check.state)
        assertEquals("EUR", check.currencyCode)
        assertEquals(250.0, check.availableMajor, 0.0001)
    }

    @Test
    fun fundingIsUnfundedWhenNoBalanceInCurrency() {
        val balances = listOf(StripeCurrencyBalance("USD", 80.0, 8000L))
        val check = PayoutDestinationRules.checkFunding(balances, "EUR", balancesLoaded = true)
        assertEquals(PayoutFundingState.UNFUNDED, check.state)
    }

    @Test
    fun fundingIsUnknownUntilBalancesLoad() {
        val check = PayoutDestinationRules.checkFunding(emptyList(), "EUR", balancesLoaded = false)
        assertEquals(PayoutFundingState.UNKNOWN, check.state)
    }
}
