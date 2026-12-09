package joystie.child.app.ui.components

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import joystie.child.app.ui.theme.JoystieColors
import joystie.child.app.ui.theme.JoystieDimens
import joystie.child.app.ui.theme.JoystieType

/** One funnel step: scrollable copy, white primary button pinned to the bottom. */
@Composable
fun StepScaffold(
    title: String,
    body: String,
    primary: String,
    onPrimary: () -> Unit,
    modifier: Modifier = Modifier,
    primaryEnabled: Boolean = true,
    error: String? = null,
    secondary: String? = null,
    onSecondary: () -> Unit = {},
    art: @Composable () -> Unit = {},
    extra: @Composable () -> Unit = {},
) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .safeDrawingPadding()
            .padding(horizontal = JoystieDimens.Gutter),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = JoystieDimens.ContentMaxWidth)
                .weight(1f)
                .verticalScroll(rememberScrollState()),
        ) {
            Spacer(Modifier.height(32.dp))
            art()
            Text(text = title, style = JoystieType.Display, color = JoystieColors.White)
            Spacer(Modifier.height(12.dp))
            Text(text = body, style = JoystieType.Body, color = JoystieColors.Green200)
            Spacer(Modifier.height(24.dp))
            extra()
        }
        Column(
            modifier = Modifier
                .widthIn(max = JoystieDimens.ContentMaxWidth)
                .fillMaxWidth()
                .padding(bottom = 24.dp),
        ) {
            if (!error.isNullOrBlank()) {
                Text(text = error, style = JoystieType.Caption, color = JoystieColors.Error)
                Spacer(Modifier.height(12.dp))
            }
            JoystiePrimaryButton(text = primary, onClick = onPrimary, enabled = primaryEnabled)
            if (secondary != null) {
                Spacer(Modifier.height(12.dp))
                JoystieSecondaryButton(text = secondary, onClick = onSecondary)
            }
        }
    }
}
