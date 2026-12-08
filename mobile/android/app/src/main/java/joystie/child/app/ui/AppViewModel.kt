package joystie.child.app.ui

import android.app.Application
import android.content.Intent
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import joystie.child.app.BuildConfig
import joystie.child.app.pairing.PairingClient
import joystie.child.app.pairing.PairingException
import joystie.child.app.pairing.codeFromIntent
import joystie.child.app.pairing.isOurLink
import joystie.child.app.pairing.isSyncLink
import joystie.child.app.pairing.readInstallCode
import joystie.child.app.session.ChildGender
import joystie.child.app.session.DeviceSession
import joystie.child.app.usage.UsageAccess
import joystie.child.app.usage.UsageSync
import joystie.child.app.usage.UsageSyncException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class AppScreen { Connecting, Disclosure, UsageAccess, Connected }

data class AppUiState(
    val screen: AppScreen = AppScreen.Connecting,
    val gender: ChildGender = ChildGender.Unknown,
    val childName: String = "",
    val code: String = "",
    val busy: Boolean = false,
    val error: String? = null,
    val brand: UsageAccess.Brand = UsageAccess.Brand.Other,
    val lastSyncAt: String? = null,
    val syncNote: String? = null,
)

class AppViewModel(app: Application) : AndroidViewModel(app) {
    private val session = DeviceSession(app)
    private val pairing = PairingClient()
    private val sync = UsageSync()

    private val _state = MutableStateFlow(AppUiState())
    val state: StateFlow<AppUiState> = _state

    private var lookedForInstallCode = false

    init {
        _state.value = restore()
        if (!pairing.signedIn() && !lookedForInstallCode) {
            lookedForInstallCode = true
            viewModelScope.launch {
                val code = runCatching { readInstallCode(getApplication()) }.getOrNull()
                if (!code.isNullOrBlank() && !pairing.signedIn()) claim(code)
            }
        }
    }

    fun onIntent(intent: Intent?) {
        if (!isOurLink(intent, BuildConfig.DEEP_LINK_SCHEME)) return
        val code = codeFromIntent(intent)
        if (code != null) {
            _state.update { it.copy(code = code, screen = AppScreen.Connecting) }
            claim(code)
            return
        }
        if (isSyncLink(intent)) openCurrentStep()
    }

    fun onCodeChange(value: String) {
        _state.update { it.copy(code = value.filter { ch -> ch.isDigit() }.take(6), error = null) }
    }

    fun submitCode() = claim(_state.value.code)

    fun acceptDisclosure() {
        session.disclosureAccepted = true
        openCurrentStep()
    }

    fun onResume() {
        if (_state.value.screen == AppScreen.UsageAccess && UsageAccess.isGranted(getApplication())) {
            openCurrentStep()
        }
    }

    fun syncNow() {
        if (_state.value.busy) return
        if (reviewMode() && session.reviewUnlocked && !pairing.signedIn()) {
            viewModelScope.launch {
                _state.update { it.copy(busy = true, syncNote = null, error = null) }
                delay(600)
                val at = java.time.Instant.now().toString()
                session.lastSyncAt = at
                _state.update { it.copy(busy = false, lastSyncAt = at, syncNote = "sent") }
            }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(busy = true, syncNote = null, error = null) }
            val app = getApplication<Application>()
            if (!UsageAccess.isGranted(app)) {
                if (pairing.signedIn()) runCatching { sync.reportPermissionOff(app) }
                _state.update {
                    it.copy(busy = false, screen = AppScreen.UsageAccess, brand = UsageAccess.brandHint(app), syncNote = null)
                }
                return@launch
            }
            val syncedAt = runCatching { sync.upload(app) }
            syncedAt.onSuccess { at ->
                session.lastSyncAt = at
                _state.update { it.copy(busy = false, lastSyncAt = at, syncNote = "sent") }
            }
            syncedAt.onFailure { error ->
                if (error is UsageSyncException.Permission) {
                    _state.update {
                        it.copy(busy = false, screen = AppScreen.UsageAccess, brand = UsageAccess.brandHint(app), syncNote = null)
                    }
                } else {
                    _state.update { it.copy(busy = false, syncNote = syncNoteFor(error)) }
                }
            }
        }
    }

    private fun claim(code: String) {
        if (_state.value.busy) return
        if (reviewMode() && code == "000000") {
            session.reviewUnlocked = true
            _state.update { it.copy(busy = false, error = null, code = code) }
            openCurrentStep()
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(busy = true, error = null, code = code) }
            val paired = runCatching { pairing.claim(code) }
            paired.onSuccess { child ->
                session.reviewUnlocked = false
                session.childName = child.name
                session.gender = child.gender
                _state.update {
                    it.copy(busy = false, childName = child.name, gender = child.gender, error = null)
                }
                openCurrentStep()
            }
            paired.onFailure { error ->
                _state.update { it.copy(busy = false, error = errorCode(error), screen = AppScreen.Connecting) }
            }
        }
    }

    private fun restore(): AppUiState {
        val gender = session.gender
        val screen = when {
            !hasSession() -> AppScreen.Connecting
            !session.disclosureAccepted -> AppScreen.Disclosure
            !UsageAccess.isGranted(getApplication()) -> AppScreen.UsageAccess
            else -> AppScreen.Connected
        }
        return AppUiState(
            screen = screen,
            gender = gender,
            childName = session.childName,
            brand = UsageAccess.brandHint(getApplication()),
            lastSyncAt = session.lastSyncAt,
        )
    }

    private fun openCurrentStep() {
        val screen = when {
            !hasSession() -> AppScreen.Connecting
            !session.disclosureAccepted -> AppScreen.Disclosure
            !UsageAccess.isGranted(getApplication()) -> AppScreen.UsageAccess
            else -> AppScreen.Connected
        }
        _state.update {
            it.copy(
                screen = screen,
                gender = session.gender,
                childName = session.childName,
                brand = UsageAccess.brandHint(getApplication()),
                lastSyncAt = session.lastSyncAt,
                error = null,
            )
        }
    }

    /** intgr debug only. Prod and any release build ignore 000000. */
    private fun reviewMode(): Boolean = BuildConfig.DEBUG && BuildConfig.ENV == "intgr"

    private fun hasSession(): Boolean = pairing.signedIn() || (reviewMode() && session.reviewUnlocked)

    private fun syncNoteFor(error: Throwable): String = when (error) {
        UsageSyncException.Offline -> "offline"
        UsageSyncException.Denied -> "denied"
        else -> "failed"
    }

    private fun errorCode(error: Throwable): String = when (error) {
        PairingException.NotFound -> "missing"
        PairingException.Used -> "used"
        PairingException.Expired -> "expired"
        else -> "failed"
    }
}
