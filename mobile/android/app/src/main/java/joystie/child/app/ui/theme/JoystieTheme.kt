package joystie.child.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import joystie.child.app.R

/**
 * Joystie design system in Compose. Values mirror `src/styles/tokens.css` and
 * `.cursor/rules/dsm.mdc`; names follow Figma (`green/100` is `Green100` here,
 * which the web calls `v03-green-150`).
 */
object JoystieColors {
    val Green900 = Color(0xFF092125)
    val Green700 = Color(0xFF243E35)
    val Green600 = Color(0xFF3D574E)
    val Green400 = Color(0xFF7A8D87)
    val Green300 = Color(0xFF90A79F)
    val Green200 = Color(0xFFB0C6BF)
    val Green100 = Color(0xFFCADCD6)
    val Green50 = Color(0xFFE3EDEA)
    val Blue500 = Color(0xFF40626A)
    val Blue400 = Color(0xFF527079)
    val Blue200 = Color(0xFF97ABB1)
    val Turquoise200 = Color(0xFF00FFB3)
    val Turquoise300 = Color(0xFF1BECAE)
    val Turquoise950 = Color(0xFF031D15)
    val Error = Color(0xFFFF5182)
    val White = Color(0xFFFFFFFF)

    /** Figma Ellipse 385, the bottom mint glow. */
    val MintGlow = Color(0xFF00D978)
    val GridLine = Color(0x0DFFFFFF)
    val CardFill = Color(0x0DFFFFFF)
    val CardBorder = Color(0x40FFFFFF)
}

object JoystieDimens {
    val Gutter = 24.dp
    val ContentMaxWidth = 327.dp
    val ButtonHeight = 55.dp
    val ButtonRadius = 22.dp
    val ButtonMediumHeight = 48.dp
    val ButtonMediumRadius = 18.dp
    val CardRadius = 24.dp
    val GridCell = 80.dp
}

private fun rubik(weight: Int) = Font(
    resId = R.font.rubik,
    weight = FontWeight(weight),
    variationSettings = FontVariation.Settings(FontVariation.weight(weight)),
)

val Rubik = FontFamily(rubik(400), rubik(500), rubik(600), rubik(700), rubik(800))

/** Rubik runs about -2% tracking across the design system. */
private val Tracking = (-0.02).em

object JoystieType {
    val Display = TextStyle(fontFamily = Rubik, fontWeight = FontWeight.Bold, fontSize = 40.sp, lineHeight = 44.sp, letterSpacing = (-0.8).sp)
    val Lead = TextStyle(fontFamily = Rubik, fontWeight = FontWeight.Normal, fontSize = 24.sp, lineHeight = 30.sp, letterSpacing = (-0.36).sp)
    val Title = TextStyle(fontFamily = Rubik, fontWeight = FontWeight.Bold, fontSize = 20.sp, lineHeight = 24.sp, letterSpacing = Tracking)
    val Body = TextStyle(fontFamily = Rubik, fontWeight = FontWeight.Normal, fontSize = 16.sp, lineHeight = 21.6.sp, letterSpacing = Tracking)
    val BodyBold = Body.copy(fontWeight = FontWeight.Bold)
    val Caption = TextStyle(fontFamily = Rubik, fontWeight = FontWeight.Normal, fontSize = 14.sp, lineHeight = 17.5.sp, letterSpacing = Tracking)
    val Button = TextStyle(fontFamily = Rubik, fontWeight = FontWeight.Bold, fontSize = 18.sp, lineHeight = 21.6.sp, letterSpacing = Tracking)
    val ButtonMedium = Button.copy(fontSize = 16.sp, lineHeight = 20.5.sp)
    val Eyebrow = TextStyle(fontFamily = Rubik, fontWeight = FontWeight.Normal, fontSize = 18.sp, lineHeight = 30.sp, letterSpacing = 3.78.sp)
}

private val ColorScheme = darkColorScheme(
    primary = JoystieColors.White,
    onPrimary = JoystieColors.Green900,
    secondary = JoystieColors.Turquoise300,
    onSecondary = JoystieColors.Turquoise950,
    background = JoystieColors.Green900,
    onBackground = JoystieColors.White,
    surface = JoystieColors.Green900,
    onSurface = JoystieColors.White,
    onSurfaceVariant = JoystieColors.Green200,
    outline = JoystieColors.CardBorder,
    error = JoystieColors.Error,
)

private val Typography = Typography(
    displayLarge = JoystieType.Display,
    headlineSmall = JoystieType.Lead,
    titleMedium = JoystieType.Title,
    bodyLarge = JoystieType.Body,
    bodyMedium = JoystieType.Caption,
    labelLarge = JoystieType.Button,
)

/** The app is Hebrew only, so it stays right-to-left even on an English-language phone. */
@Composable
fun JoystieTheme(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        MaterialTheme(colorScheme = ColorScheme, typography = Typography, content = content)
    }
}
