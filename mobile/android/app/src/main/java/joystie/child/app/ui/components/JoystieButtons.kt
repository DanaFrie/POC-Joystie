package joystie.child.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import joystie.child.app.ui.theme.JoystieColors
import joystie.child.app.ui.theme.JoystieDimens
import joystie.child.app.ui.theme.JoystieTheme
import joystie.child.app.ui.theme.JoystieType

/** DSM `CTA_Button` Large Primary: white fill, green-900 label. Disabled is white 30% with a 50% label. */
@Composable
fun JoystiePrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier
            .widthIn(max = JoystieDimens.ContentMaxWidth)
            .fillMaxWidth()
            .height(JoystieDimens.ButtonHeight),
        shape = RoundedCornerShape(JoystieDimens.ButtonRadius),
        colors = ButtonDefaults.buttonColors(
            containerColor = JoystieColors.White,
            contentColor = JoystieColors.Green900,
            disabledContainerColor = JoystieColors.White.copy(alpha = 0.3f),
            disabledContentColor = JoystieColors.Green900.copy(alpha = 0.5f),
        ),
    ) {
        Text(text = text, style = JoystieType.Button)
    }
}

/** DSM `CTA_Button` Large Secondary: transparent, 1dp white border, white label. */
@Composable
fun JoystieSecondaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier
            .widthIn(max = JoystieDimens.ContentMaxWidth)
            .fillMaxWidth()
            .height(JoystieDimens.ButtonHeight),
        shape = RoundedCornerShape(JoystieDimens.ButtonRadius),
        border = BorderStroke(1.dp, if (enabled) JoystieColors.White else JoystieColors.White.copy(alpha = 0.3f)),
        colors = ButtonDefaults.outlinedButtonColors(
            contentColor = JoystieColors.White,
            disabledContentColor = JoystieColors.White.copy(alpha = 0.5f),
        ),
    ) {
        Text(text = text, style = JoystieType.Button)
    }
}

@Preview(widthDp = 375, heightDp = 300, locale = "he")
@Composable
private fun ButtonsPreview() {
    JoystieTheme {
        JoystieBackground {
            Column(Modifier.padding(JoystieDimens.Gutter)) {
                JoystiePrimaryButton(text = "סנכרון עכשיו", onClick = {})
                Spacer(Modifier.height(12.dp))
                JoystiePrimaryButton(text = "סנכרון עכשיו", onClick = {}, enabled = false)
                Spacer(Modifier.height(12.dp))
                JoystieSecondaryButton(text = "אחר כך", onClick = {})
            }
        }
    }
}
