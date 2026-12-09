package joystie.child.app.ui

import android.app.Application
import android.content.Intent
import android.net.Uri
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

/** Login is email then code. The wallet is the web page. The sync screens open from the wallet. */
enum class AppScreen { LoginEmail, LoginCode, Wallet, Disclosure, UsageAccess, Sync }

data class AppUiState(
    val screen: AppScreen = AppScreen.LoginEmail,
    val gender: ChildGender = ChildGender.Unknown,
    val childName: String = "",
    val email: String = "",
    val code: String = "",
    val busy: Boolean = false,
    val error: String? = null,
    val brand: UsageAccess.Brand = UsageAccess.Brand.Other,
    val lastSyncAt: String? = null,
    val syncNote: String? = null,
    /** Null in review mode, which shows a stand-in instead of the web wallet. */
    val walletUrl: String? = null,
    /** Epoch millis when «send again» unlocks. */
    val resendAt: Long = 0L,
    /** The 10-day session ended; the email screen says why. */
    val sessionEnded: Boolean = false,
)

class AppViewModel(app: Application) : AndroidViewModel(app) {
    private val session = DeviceSession(app)
    private val pairing = PairingClient()
    private val sync = UsageSync()

    private val _state = MutableStateFlow(AppUiState())
    val state: StateFlow<AppUiState> = _state

    init {
        if (signedInButExpired()) endSession(sessionEnded = true) else _state.value = restore()
        if (!hasSession()) {
            viewModelScope.launch {
                val code = runCatching { readInstallCode(getApplication()) }.getOrNull()
                if (!code.isNullOrBlank() && !hasSession()) claim(code)
            }
        }
    }

    fun onIntent(intent: Intent?) {
        if (!isOurLink(intent, BuildConfig.DEEP_LINK_SCHEME)) return
        val code = codeFromIntent(intent)
        if (code != null) {
            _state.update { it.copy(code = code, screen = AppScreen.LoginCode) }
            claim(code)
            return
        }
        if (isSyncLink(intent)) openSync()
    }

    fun onEmailChange(value: String) {
        _state.update { it.copy(email = value.trim(), error = null) }
    }

    fun submitEmail() = sendEmailCode(resend = false)

    fun resendCode() = sendEmailCode(resend = true)

    fun changeEmail() {
        _state.update { it.copy(screen = AppScreen.LoginEmail, code = "", error = null) }
    }

    fun onCodeChange(value: String) {
        _state.update { it.copy(code = value.filter { ch -> ch.isDigit() }.take(6), error = null) }
    }

    fun submitCode() = claim(_state.value.code)

    /** Called by the wallet page through `window.JoystieApp.openSync()`. */
    fun openSync() {
        if (!ensureSession()) return
        _state.update { it.copy(syncNote = null, error = null) }
        openSyncStep()
    }

    /** Called by the wallet menu through `window.JoystieApp.signOut()`. */
    fun signOut() = endSession(sessionEnded = false)

    fun closeSync() {
        _state.update { it.copy(screen = AppScreen.Wallet, syncNote = null, error = null) }
    }

    /** Returns false when the screen has nothing to go back to, so the system closes the app. */
    fun back(): Boolean = when (_state.value.screen) {
        AppScreen.LoginCode -> {
            changeEmail()
            true
        }
        AppScreen.Disclosure, AppScreen.UsageAccess, AppScreen.Sync -> {
            closeSync()
            true
        }
        AppScreen.LoginEmail, AppScreen.Wallet -> false
    }

    fun acceptDisclosure() {
        session.disclosureAccepted = true
        openSyncStep()
    }

    fun onResume() {
        if (signedInButExpired()) {
            endSession(sessionEnded = true)
            return
        }
        if (_state.value.screen == AppScreen.UsageAccess && UsageAccess.isGranted(getApplication())) {
            openSyncStep()
        }
    }

    fun syncNow() {
        if (_state.value.busy || !ensureSession()) return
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
                try {
                    sync.reportPermissionOff(app)
                } catch (_: UsageSyncException) {
                }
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
                when (error) {
                    UsageSyncException.Permission -> _state.update {
                        it.copy(busy = false, screen = AppScreen.UsageAccess, brand = UsageAccess.brandHint(app), syncNote = null)
                    }
                    UsageSyncException.SessionEnded -> endSession(sessionEnded = true)
                    else -> _state.update { it.copy(busy = false, syncNote = syncNoteFor(error)) }
                }
            }
        }
    }

    private fun sendEmailCode(resend: Boolean) {
        val current = _state.value
        if (current.busy) return
        if (resend && System.currentTimeMillis() < current.resendAt) return
        val email = current.email.trim().lowercase()
        if (!EMAIL.matches(email)) {
            _state.update { it.copy(error = "bad_email") }
            return
        }
        if (reviewMode() && email.startsWith(REVIEW_CLOSED_PREFIX)) {
            _state.update { it.copy(error = "wallet_closed") }
            return
        }
        if (reviewMode()) {
            session.parentEmail = email
            _state.update { it.copy(screen = AppScreen.LoginCode, error = null, code = "", resendAt = System.currentTimeMillis() + RESEND_MS) }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(busy = true, error = null) }
            val sent = runCatching { pairing.requestEmailCode(email) }
            sent.onSuccess {
                session.parentEmail = email
                _state.update {
                    it.copy(
                        busy = false,
                        screen = AppScreen.LoginCode,
                        code = if (resend) it.code else "",
                        sessionEnded = false,
                        resendAt = System.currentTimeMillis() + RESEND_MS,
                    )
                }
            }
            sent.onFailure { error -> _state.update { it.copy(busy = false, error = errorCode(error)) } }
        }
    }

    private fun claim(code: String) {
        if (_state.value.busy) return
        if (reviewMode() && code == REVIEW_CODE) {
            session.reviewUnlocked = true
            session.signedInAt = System.currentTimeMillis()
            session.walletToken = null
            _state.update { it.copy(busy = false, error = null, code = "", sessionEnded = false) }
            openWallet()
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(busy = true, error = null, code = code) }
            val paired = runCatching { pairing.claim(code) }
            paired.onSuccess { child ->
                session.reviewUnlocked = false
                session.signedInAt = System.currentTimeMillis()
                session.walletToken = child.walletToken
                session.childName = child.name
                session.gender = child.gender
                _state.update {
                    it.copy(busy = false, childName = child.name, gender = child.gender, error = null, code = "", sessionEnded = false)
                }
                openWallet()
            }
            paired.onFailure { error ->
                _state.update { it.copy(busy = false, error = errorCode(error), screen = AppScreen.LoginCode) }
            }
        }
    }

    private fun restore(): AppUiState = AppUiState(
        screen = if (hasSession()) AppScreen.Wallet else AppScreen.LoginEmail,
        gender = session.gender,
        childName = session.childName,
        email = session.parentEmail,
        brand = UsageAccess.brandHint(getApplication()),
        lastSyncAt = session.lastSyncAt,
        walletUrl = walletUrl(),
    )

    private fun openWallet() {
        _state.update {
            it.copy(
                screen = AppScreen.Wallet,
                gender = session.gender,
                childName = session.childName,
                walletUrl = walletUrl(),
                error = null,
            )
        }
    }

    private fun openSyncStep() {
        val app = getApplication<Application>()
        val screen = when {
            !session.disclosureAccepted -> AppScreen.Disclosure
            !UsageAccess.isGranted(app) -> AppScreen.UsageAccess
            else -> AppScreen.Sync
        }
        _state.update {
            it.copy(screen = screen, brand = UsageAccess.brandHint(app), lastSyncAt = session.lastSyncAt, error = null)
        }
    }

    /** Signs out only. Usage access and the disclosure stay, so the next login lands on the wallet. */
    private fun endSession(sessionEnded: Boolean) {
        pairing.signOut()
        session.clearSignIn()
        _state.value = AppUiState(
            screen = AppScreen.LoginEmail,
            gender = session.gender,
            childName = session.childName,
            email = session.parentEmail,
            brand = UsageAccess.brandHint(getApplication()),
            lastSyncAt = session.lastSyncAt,
            sessionEnded = sessionEnded,
        )
    }

    private fun ensureSession(): Boolean {
        if (hasSession()) return true
        endSession(sessionEnded = signedInButExpired())
        return false
    }

    private fun walletUrl(): String? {
        if (reviewMode() && session.reviewUnlocked) return BuildConfig.REVIEW_WALLET_URL.ifBlank { null }
        val token = session.walletToken ?: return null
        return "${BuildConfig.WEB_BASE_URL}/wallet?token=${Uri.encode(token)}"
    }

    /** intgr debug only. Prod and any release build ignore 000000. */
    private fun reviewMode(): Boolean = BuildConfig.DEBUG && BuildConfig.ENV == "intgr"

    private fun signedIn(): Boolean = pairing.signedIn() || (reviewMode() && session.reviewUnlocked)

    private fun hasSession(): Boolean = signedIn() && !session.sessionExpired()

    private fun signedInButExpired(): Boolean = signedIn() && session.sessionExpired()

    private fun syncNoteFor(error: Throwable): String = when (error) {
        UsageSyncException.Offline -> "offline"
        UsageSyncException.Denied -> "denied"
        else -> "failed"
    }

    private fun errorCode(error: Throwable): String = when (error) {
        PairingException.NotFound -> "missing"
        PairingException.Used -> "used"
        PairingException.Expired -> "expired"
        PairingException.BadEmail -> "bad_email"
        PairingException.TooMany -> "too_many"
        PairingException.WalletClosed -> "wallet_closed"
        PairingException.Offline -> "offline"
        else -> "failed"
    }

    private companion object {
        const val REVIEW_CODE = "000000"
        /** intgr debug: an email starting with this shows the «wallet not open» error. */
        const val REVIEW_CLOSED_PREFIX = "closed"
        const val RESEND_MS = 60_000L
        val EMAIL = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")
    }
}
