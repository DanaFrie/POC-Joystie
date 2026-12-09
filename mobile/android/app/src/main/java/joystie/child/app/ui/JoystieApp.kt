package joystie.child.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import joystie.child.app.R
import joystie.child.app.session.pick
import joystie.child.app.ui.components.JoystieBackground
import joystie.child.app.ui.components.FieldLabel
import joystie.child.app.ui.components.JoystieCodeField
import joystie.child.app.ui.components.JoystieEmailField
import joystie.child.app.ui.components.LoginScaffold
import joystie.child.app.ui.components.LoginTextLink
import joystie.child.app.ui.components.StepScaffold
import joystie.child.app.ui.theme.JoystieColors
import joystie.child.app.ui.theme.JoystieType
import joystie.child.app.usage.UsageAccess
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

@Composable
fun JoystieApp(viewModel: AppViewModel) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    var opening by remember { mutableStateOf(true) }
    LaunchedEffect(Unit) {
        delay(2500)
        opening = false
    }
    // Web login and the wallet paint their own canvas: no grid, no glow.
    val plain = !opening && state.screen in PLAIN_SCREENS
    JoystieBackground(showGrid = !plain, showGlow = !plain) {
        if (opening) {
            Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                Dori()
                Text(
                    text = stringResource(R.string.app_name),
                    style = JoystieType.Display,
                    color = JoystieColors.White,
                )
            }
            return@JoystieBackground
        }
        BackHandler(enabled = state.screen in BACK_SCREENS) { viewModel.back() }
        when (state.screen) {
            AppScreen.LoginEmail -> LoginEmailStep(state, viewModel)
            AppScreen.LoginCode -> LoginCodeStep(state, viewModel)
            AppScreen.Wallet -> {
                val url = state.walletUrl
                if (url != null) {
                    WalletScreen(url = url, onOpenSync = viewModel::openSync, onSignOut = viewModel::signOut)
                } else {
                    ReviewWalletStep(viewModel)
                }
            }
            AppScreen.Disclosure -> DisclosureStep(state, viewModel)
            AppScreen.UsageAccess -> UsageAccessStep(state, viewModel)
            AppScreen.Sync -> SyncStep(state, viewModel)
        }
    }
}

private val PLAIN_SCREENS = setOf(AppScreen.LoginEmail, AppScreen.LoginCode, AppScreen.Wallet)

private val BACK_SCREENS = setOf(AppScreen.LoginCode, AppScreen.Disclosure, AppScreen.UsageAccess, AppScreen.Sync)

@Composable
private fun LoginEmailStep(state: AppUiState, viewModel: AppViewModel) {
    LoginScaffold(
        title = stringResource(R.string.login_title),
        body = stringResource(R.string.login_email_body),
        notice = if (state.sessionEnded) stringResource(R.string.login_session_ended) else null,
        primary = stringResource(if (state.busy) R.string.login_email_sending else R.string.login_email_button),
        onPrimary = viewModel::submitEmail,
        primaryEnabled = state.email.isNotBlank() && !state.busy,
        error = state.error?.let { loginError(it) },
    ) {
        JoystieEmailField(
            label = stringResource(R.string.login_email_label),
            value = state.email,
            onValueChange = viewModel::onEmailChange,
            onDone = viewModel::submitEmail,
            enabled = !state.busy,
        )
    }
}

@Composable
private fun LoginCodeStep(state: AppUiState, viewModel: AppViewModel) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(state.resendAt) {
        while (System.currentTimeMillis() < state.resendAt) {
            now = System.currentTimeMillis()
            delay(1000)
        }
        now = System.currentTimeMillis()
    }
    val waitSeconds = ((state.resendAt - now + 999) / 1000).toInt().coerceAtLeast(0)
    LoginScaffold(
        title = stringResource(R.string.login_code_title),
        body = stringResource(R.string.login_code_body, state.email),
        primary = stringResource(if (state.busy) R.string.login_code_checking else R.string.login_code_button),
        onPrimary = viewModel::submitCode,
        primaryEnabled = state.code.length == 6 && !state.busy,
        error = state.error?.let { loginError(it) },
    ) {
        Column(Modifier.fillMaxWidth()) {
            FieldLabel(stringResource(R.string.login_code_label))
            Spacer(Modifier.height(2.dp))
            JoystieCodeField(value = state.code, onValueChange = viewModel::onCodeChange)
            Spacer(Modifier.height(12.dp))
            if (waitSeconds > 0) {
                Text(
                    text = stringResource(R.string.login_resend_wait, waitSeconds),
                    style = JoystieType.Caption,
                    color = JoystieColors.Green400,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                )
            } else {
                LoginTextLink(text = stringResource(R.string.login_resend), onClick = viewModel::resendCode, enabled = !state.busy)
            }
            LoginTextLink(text = stringResource(R.string.login_change_email), onClick = viewModel::changeEmail, enabled = !state.busy)
        }
    }
}

@Composable
private fun loginError(code: String): String = when (code) {
    "bad_email" -> stringResource(R.string.login_bad_email)
    "too_many" -> stringResource(R.string.login_too_many)
    "wallet_closed" -> stringResource(R.string.login_wallet_closed)
    "offline" -> stringResource(R.string.login_offline)
    "missing" -> stringResource(R.string.connect_code_missing)
    "used" -> stringResource(R.string.connect_code_used)
    "expired" -> stringResource(R.string.connect_code_expired)
    else -> stringResource(R.string.connect_failed)
}

/** intgr debug (000000) has no wallet token, so a stand-in carries the sync button. */
@Composable
private fun ReviewWalletStep(viewModel: AppViewModel) {
    StepScaffold(
        title = stringResource(R.string.wallet_review_title),
        body = stringResource(R.string.wallet_review_body),
        primary = stringResource(R.string.wallet_review_sync),
        onPrimary = viewModel::openSync,
        secondary = stringResource(R.string.wallet_sign_out),
        onSecondary = viewModel::signOut,
        art = { Dori() },
    )
}

@Composable
private fun DisclosureStep(state: AppUiState, viewModel: AppViewModel) {
    StepScaffold(
        title = stringResource(R.string.disclosure_title),
        body = stringResource(state.gender.pick(R.string.disclosure_body_boy, R.string.disclosure_body_girl, R.string.disclosure_body_neutral)),
        primary = stringResource(state.gender.pick(R.string.disclosure_button_boy, R.string.disclosure_button_girl, R.string.disclosure_button_neutral)),
        onPrimary = viewModel::acceptDisclosure,
        art = { Dori() },
    )
}

@Composable
private fun UsageAccessStep(state: AppUiState, viewModel: AppViewModel) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val hint = when (state.brand) {
        UsageAccess.Brand.Samsung -> state.gender.pick(R.string.access_samsung_boy, R.string.access_samsung_girl, R.string.access_samsung_neutral)
        UsageAccess.Brand.Xiaomi -> state.gender.pick(R.string.access_xiaomi_boy, R.string.access_xiaomi_girl, R.string.access_xiaomi_neutral)
        UsageAccess.Brand.Other -> state.gender.pick(R.string.access_body_boy, R.string.access_body_girl, R.string.access_body_neutral)
    }
    StepScaffold(
        title = stringResource(state.gender.pick(R.string.access_title_boy, R.string.access_title_girl, R.string.access_title_neutral)),
        body = stringResource(state.gender.pick(R.string.access_body_boy, R.string.access_body_girl, R.string.access_body_neutral)),
        primary = stringResource(state.gender.pick(R.string.access_button_boy, R.string.access_button_girl, R.string.access_button_neutral)),
        onPrimary = { context.startActivity(UsageAccess.settingsIntent()) },
        extra = {
            if (state.brand != UsageAccess.Brand.Other) {
                Text(text = stringResource(hint), style = JoystieType.Body, color = JoystieColors.Green100)
                Spacer(Modifier.height(12.dp))
            }
            Text(
                text = stringResource(state.gender.pick(R.string.access_waiting_boy, R.string.access_waiting_girl, R.string.access_waiting_neutral)),
                style = JoystieType.Caption,
                color = JoystieColors.Blue200,
            )
            Spacer(Modifier.height(12.dp))
            Text(
                text = stringResource(R.string.access_parent),
                style = JoystieType.Caption,
                color = JoystieColors.Blue200,
            )
        },
    )
}

@Composable
private fun SyncStep(state: AppUiState, viewModel: AppViewModel) {
    val title = if (state.childName.isBlank()) {
        stringResource(state.gender.pick(R.string.connected_title_noname_boy, R.string.connected_title_noname_girl, R.string.connected_title_neutral))
    } else {
        stringResource(state.gender.pick(R.string.connected_title_boy, R.string.connected_title_girl, R.string.connected_title_named_neutral), state.childName)
    }
    val syncLine = state.lastSyncAt?.let { stringResource(R.string.connected_last_sync, formatSync(it)) }
        ?: stringResource(R.string.connected_never)
    val failure = when (state.syncNote) {
        "offline" -> stringResource(state.gender.pick(R.string.sync_offline_boy, R.string.sync_offline_girl, R.string.sync_offline_neutral))
        "denied" -> stringResource(state.gender.pick(R.string.sync_denied_boy, R.string.sync_denied_girl, R.string.sync_denied_neutral))
        "failed" -> stringResource(state.gender.pick(R.string.sync_failed_boy, R.string.sync_failed_girl, R.string.sync_failed_neutral))
        else -> null
    }
    StepScaffold(
        title = title,
        body = syncLine,
        primary = stringResource(
            if (state.busy) {
                state.gender.pick(R.string.sync_working_boy, R.string.sync_working_girl, R.string.sync_working_neutral)
            } else {
                state.gender.pick(R.string.sync_button_boy, R.string.sync_button_girl, R.string.sync_button_neutral)
            },
        ),
        onPrimary = viewModel::syncNow,
        primaryEnabled = !state.busy,
        error = failure,
        secondary = stringResource(R.string.sync_back),
        onSecondary = viewModel::closeSync,
        art = { Dori() },
        extra = {
            if (state.syncNote == "sent") {
                Text(text = stringResource(R.string.sync_done), style = JoystieType.Body, color = JoystieColors.Turquoise300)
            }
        },
    )
}

@Composable
private fun Dori() {
    Image(
        painter = painterResource(R.drawable.dori_happy),
        contentDescription = null,
        contentScale = ContentScale.Fit,
        modifier = Modifier.size(180.dp),
    )
    Spacer(Modifier.height(16.dp))
}

private val syncClock: DateTimeFormatter = DateTimeFormatter.ofPattern("d.M HH:mm")

private fun formatSync(iso: String): String = runCatching {
    Instant.parse(iso).atZone(ZoneId.systemDefault()).format(syncClock)
}.getOrDefault(iso)
