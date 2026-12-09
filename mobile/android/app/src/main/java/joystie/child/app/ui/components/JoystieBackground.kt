package joystie.child.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import joystie.child.app.ui.theme.JoystieColors
import joystie.child.app.ui.theme.JoystieDimens

/**
 * Dark funnel canvas: green fill, 80dp grid, and the bottom-left mint glow
 * (web `OnboardingGridLayer` + `OnboardingMintGlow`). The glow is a radial
 * gradient because `Modifier.blur` needs Android 12 and minSdk is 26.
 */
@Composable
fun JoystieBackground(
    modifier: Modifier = Modifier,
    showGlow: Boolean = true,
    showGrid: Boolean = true,
    content: @Composable BoxScope.() -> Unit,
) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(JoystieColors.Green900)
            .drawBehind {
                if (showGrid) {
                    val cell = JoystieDimens.GridCell.toPx()
                    val stroke = 1.dp.toPx()
                    var x = 0f
                    while (x < size.width) {
                        drawLine(JoystieColors.GridLine, Offset(x, 0f), Offset(x, size.height), stroke)
                        x += cell
                    }
                    var y = 0f
                    while (y < size.height) {
                        drawLine(JoystieColors.GridLine, Offset(0f, y), Offset(size.width, y), stroke)
                        y += cell
                    }
                }
                if (showGlow) {
                    // Figma Ellipse 385: 272dp disc, left -98dp, 217dp below the screen, blur 150.
                    val center = Offset((-98 + 136).dp.toPx(), size.height + (217 - 136).dp.toPx())
                    val radius = (136 + 150).dp.toPx()
                    drawCircle(
                        brush = Brush.radialGradient(
                            0f to JoystieColors.MintGlow.copy(alpha = 0.55f),
                            0.45f to JoystieColors.MintGlow.copy(alpha = 0.25f),
                            1f to Color.Transparent,
                            center = center,
                            radius = radius,
                        ),
                        radius = radius,
                        center = center,
                    )
                }
            },
        content = content,
    )
}
