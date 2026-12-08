package joystie.child.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import joystie.child.app.ui.theme.JoystieColors
import joystie.child.app.ui.theme.JoystieType

/** DSM text field: 49dp, 18dp radius, white 5% fill, white 20% border. */
@Composable
fun JoystieCodeField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val shape = RoundedCornerShape(18.dp)
    BasicTextField(
        value = value,
        onValueChange = { next -> onValueChange(next.filter { it.isDigit() }.take(6)) },
        textStyle = JoystieType.Lead.copy(color = JoystieColors.Green100, textAlign = TextAlign.Center),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        singleLine = true,
        modifier = modifier
            .fillMaxWidth()
            .height(49.dp)
            .background(JoystieColors.White.copy(alpha = 0.05f), shape)
            .border(1.dp, JoystieColors.White.copy(alpha = 0.2f), shape),
        decorationBox = { inner ->
            Box(
                modifier = Modifier.fillMaxWidth(),
                contentAlignment = Alignment.Center,
            ) {
                if (value.isEmpty()) {
                    Text(text = "000000", style = JoystieType.Lead, color = JoystieColors.Green400, textAlign = TextAlign.Center)
                }
                inner()
            }
        },
    )
}
