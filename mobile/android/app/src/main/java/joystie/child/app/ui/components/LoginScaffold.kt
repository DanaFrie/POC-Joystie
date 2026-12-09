package joystie.child.app.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import joystie.child.app.R
import joystie.child.app.ui.theme.JoystieColors
import joystie.child.app.ui.theme.JoystieDimens
import joystie.child.app.ui.theme.JoystieType

/** Web login title: 30px extra-bold, -0.9 tracking. */
private val LoginTitle = JoystieType.Display.copy(
    fontWeight = FontWeight.ExtraBold,
    fontSize = 30.sp,
    lineHeight = 33.sp,
    letterSpacing = (-0.9).sp,
    textAlign = TextAlign.Center,
)

/**
 * Native copy of the web login (`LoginScreen` / `AuthFunnelScreenShell`): mountain hero on top,
 * Joystie mark, centered title, fields, white primary pinned to the bottom.
 */
@Composable
fun LoginScaffold(
    title: String,
    body: String,
    primary: String,
    onPrimary: () -> Unit,
    modifier: Modifier = Modifier,
    primaryEnabled: Boolean = true,
    notice: String? = null,
    error: String? = null,
    content: @Composable () -> Unit = {},
) {
    Box(modifier.fillMaxSize()) {
        LoginHero()
        Column(
            modifier = Modifier
                .fillMaxSize()
                .safeDrawingPadding()
                .imePadding()
                .padding(horizontal = JoystieDimens.Gutter),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Column(
                modifier = Modifier
                    .widthIn(max = JoystieDimens.ContentMaxWidth)
                    .fillMaxWidth()
                    .weight(1f)
                    .verticalScroll(rememberScrollState()),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Spacer(Modifier.height(140.dp))
                Image(
                    painter = painterResource(R.drawable.joystie_mark),
                    contentDescription = null,
                    modifier = Modifier.size(45.dp),
                )
                Spacer(Modifier.height(20.dp))
                Text(text = title, style = LoginTitle, color = JoystieColors.White, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(15.dp))
                if (!notice.isNullOrBlank()) {
                    LoginBanner(notice)
                    Spacer(Modifier.height(15.dp))
                }
                Text(
                    text = body,
                    style = JoystieType.Body.copy(textAlign = TextAlign.Center),
                    color = JoystieColors.Green100,
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(25.dp))
                content()
                Spacer(Modifier.height(24.dp))
            }
            Column(
                modifier = Modifier
                    .widthIn(max = JoystieDimens.ContentMaxWidth)
                    .fillMaxWidth()
                    .padding(bottom = 24.dp),
            ) {
                if (!error.isNullOrBlank()) {
                    Text(
                        text = error,
                        style = JoystieType.Caption.copy(textAlign = TextAlign.Center),
                        color = JoystieColors.Error,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(12.dp))
                }
                JoystiePrimaryButton(text = primary, onClick = onPrimary, enabled = primaryEnabled)
            }
        }
    }
}

/** Web `SignupHeroFrame`: 366dp mountain art, fading into the green canvas. */
@Composable
private fun LoginHero() {
    Box(
        Modifier
            .fillMaxWidth()
            .height(366.dp),
    ) {
        Image(
            painter = painterResource(R.drawable.hero),
            contentDescription = null,
            contentScale = ContentScale.Crop,
            alignment = Alignment.TopCenter,
            modifier = Modifier.fillMaxSize(),
        )
        Box(
            Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        0f to Color.Transparent,
                        0.58f to Color(0x802F2F2F),
                        1f to JoystieColors.Green900,
                    ),
                ),
        )
    }
}

/** Web login top banner: 20dp radius, white 5% fill. */
@Composable
private fun LoginBanner(text: String) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .background(JoystieColors.CardFill, RoundedCornerShape(20.dp))
            .padding(horizontal = 16.dp, vertical = 14.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            style = JoystieType.Body.copy(fontSize = 18.sp, lineHeight = 22.5.sp, textAlign = TextAlign.Center),
            color = JoystieColors.White,
        )
    }
}

/** Web `LoginField`: label above a 49dp field, 18dp radius, white 5% fill, white 20% border. */
@Composable
fun JoystieEmailField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    onDone: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    val shape = RoundedCornerShape(18.dp)
    Column(modifier.fillMaxWidth()) {
        FieldLabel(label)
        Spacer(Modifier.height(2.dp))
        BasicTextField(
            value = value,
            onValueChange = onValueChange,
            enabled = enabled,
            singleLine = true,
            textStyle = JoystieType.Body.copy(
                color = JoystieColors.White,
                textAlign = TextAlign.Right,
                textDirection = TextDirection.Ltr,
            ),
            cursorBrush = SolidColor(JoystieColors.White),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Send),
            keyboardActions = KeyboardActions(onSend = { onDone() }),
            modifier = Modifier
                .fillMaxWidth()
                .height(49.dp)
                .background(JoystieColors.White.copy(alpha = 0.05f), shape)
                .border(1.dp, JoystieColors.White.copy(alpha = 0.2f), shape)
                .padding(horizontal = 15.dp),
            decorationBox = { inner ->
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.CenterStart) { inner() }
            },
        )
    }
}

@Composable
fun FieldLabel(text: String) {
    Text(
        text = text,
        style = JoystieType.Body,
        color = JoystieColors.White,
        modifier = Modifier.padding(horizontal = 10.dp),
    )
}

/** Web «שכחתי סיסמה» link: 14sp green-100, underlined. */
@Composable
fun LoginTextLink(text: String, onClick: () -> Unit, enabled: Boolean = true) {
    Text(
        text = text,
        style = JoystieType.Caption.copy(textDecoration = if (enabled) TextDecoration.Underline else TextDecoration.None),
        color = if (enabled) JoystieColors.Green100 else JoystieColors.Green400,
        modifier = Modifier
            .clickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 6.dp),
    )
}
