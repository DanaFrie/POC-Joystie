package joystie.child.app.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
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
import joystie.child.app.ui.components.JoystieCodeField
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
    JoystieBackground {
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
        when (state.screen) {
            AppScreen.Connecting -> ConnectingStep(state, viewModel)
            AppScreen.Disclosure -> DisclosureStep(state, viewModel)
            AppScreen.UsageAccess -> UsageAccessStep(state, viewModel)
            AppScreen.Connected -> ConnectedStep(state, viewModel)
        }
    }
}

@Composable
private fun ConnectingStep(state: AppUiState, viewModel: AppViewModel) {
    StepScaffold(
        title = stringResource(R.string.connect_title),
        body = if (state.busy && state.code.isBlank()) {
            stringResource(R.string.connect_searching)
        } else {
            stringResource(R.string.connect_body)
        },
        primary = stringResource(R.string.connect_button),
        onPrimary = viewModel::submitCode,
        primaryEnabled = state.code.length == 6 && !state.busy,
        error = state.error?.let { connectError(it) },
        extra = {
            JoystieCodeField(value = state.code, onValueChange = viewModel::onCodeChange)
        },
    )
}

@Composable
private fun connectError(code: String): String = when (code) {
    "missing" -> stringResource(R.string.connect_code_missing)
    "used" -> stringResource(R.string.connect_code_used)
    "expired" -> stringResource(R.string.connect_code_expired)
    else -> stringResource(R.string.connect_failed)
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
private fun ConnectedStep(state: AppUiState, viewModel: AppViewModel) {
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
