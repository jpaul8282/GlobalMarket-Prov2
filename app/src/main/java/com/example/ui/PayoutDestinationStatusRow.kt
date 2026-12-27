package com.example.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.PayoutDestinationCheck
import com.example.data.PayoutDestinationState
import com.example.data.PayoutFundingCheck
import com.example.data.PayoutFundingState
import com.example.ui.theme.CleanBorderSubtle
import com.example.ui.theme.CleanPrimary
import com.example.ui.theme.CleanSuccess
import com.example.ui.theme.CleanSurfaceSecondary
import com.example.ui.theme.CleanTextPrimary
import com.example.ui.theme.CleanTextSecondary
import com.example.ui.theme.CleanOrange
import com.example.ui.theme.CleanOrangeText

/**
 * Compact summary of the saved bank payout destination and whether Stripe can fund it.
 * All logic lives in [com.example.data.PayoutDestinationRules]; this only renders the result.
 */
@Composable
fun PayoutDestinationStatusRow(
    destination: PayoutDestinationCheck,
    funding: PayoutFundingCheck,
    onEdit: () -> Unit
) {
    val ready = destination.state == PayoutDestinationState.READY
    val accent = if (ready) CleanSuccess else CleanOrange

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = CleanSurfaceSecondary,
        border = BorderStroke(1.dp, CleanBorderSubtle),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("payout_destination_status_row")
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(
                    imageVector = if (ready) Icons.Default.CheckCircle else Icons.Default.Warning,
                    contentDescription = null,
                    tint = accent
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Payout destination: ${if (ready) "Ready" else "Needs attention"}",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = CleanTextPrimary
                    )
                    Text(
                        text = if (destination.maskedAccount.isNotEmpty()) "Account ${destination.maskedAccount}" else "No account saved",
                        fontSize = 11.sp,
                        color = CleanTextSecondary
                    )
                }
                TextButton(
                    onClick = onEdit,
                    modifier = Modifier.testTag("payout_destination_edit_btn")
                ) {
                    Text(text = "Edit", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = CleanPrimary)
                }
            }

            destination.issues.forEach { issue ->
                Text(text = "• $issue", fontSize = 11.sp, color = CleanOrangeText)
            }

            Text(
                text = fundingLine(funding),
                fontSize = 11.sp,
                fontWeight = FontWeight.Medium,
                color = if (funding.state == PayoutFundingState.FUNDED) CleanSuccess else CleanTextSecondary,
                modifier = Modifier.testTag("payout_funding_status")
            )
        }
    }
}

private fun fundingLine(funding: PayoutFundingCheck): String = when (funding.state) {
    PayoutFundingState.FUNDED -> "Funding: ${funding.currencyCode} balance available (${"%.2f".format(funding.availableMajor)})"
    PayoutFundingState.UNFUNDED -> "Funding: no ${funding.currencyCode} balance yet. Add funds to your Stripe balance to pay out."
    PayoutFundingState.UNKNOWN -> "Funding: refresh the Stripe balance to check ${funding.currencyCode}."
}
