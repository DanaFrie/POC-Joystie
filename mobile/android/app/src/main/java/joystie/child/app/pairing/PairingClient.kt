package joystie.child.app.pairing

import android.content.Context
import com.android.installreferrer.api.InstallReferrerClient
import com.android.installreferrer.api.InstallReferrerStateListener
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.functions.FirebaseFunctions
import com.google.firebase.functions.FirebaseFunctionsException
import joystie.child.app.session.ChildGender
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.tasks.await
import kotlin.coroutines.resume

data class PairedChild(val name: String, val gender: ChildGender, val walletToken: String?)

class PairingClient(
    private val functions: FirebaseFunctions = FirebaseFunctions.getInstance("us-central1"),
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
) {
    /**
     * Unknown addresses succeed without an email, so success means "if it exists, it was sent".
     * A parent whose wallet is not open yet (no active subscription) gets [PairingException.WalletClosed].
     */
    suspend fun requestEmailCode(email: String) {
        try {
            functions.getHttpsCallable("requestDevicePairingEmail").call(hashMapOf("email" to email.trim())).await()
        } catch (error: FirebaseFunctionsException) {
            throw when (error.code) {
                FirebaseFunctionsException.Code.INVALID_ARGUMENT -> PairingException.BadEmail
                FirebaseFunctionsException.Code.RESOURCE_EXHAUSTED -> PairingException.TooMany
                FirebaseFunctionsException.Code.FAILED_PRECONDITION -> PairingException.WalletClosed
                FirebaseFunctionsException.Code.UNAVAILABLE,
                FirebaseFunctionsException.Code.DEADLINE_EXCEEDED -> PairingException.Offline
                else -> PairingException.Failed
            }
        } catch (error: java.io.IOException) {
            throw PairingException.Offline
        }
    }

    suspend fun claim(code: String): PairedChild {
        val clean = digitsCode(code) ?: throw PairingException.Invalid
        val result = try {
            functions.getHttpsCallable("claimDevicePairing").call(hashMapOf("code" to clean)).await()
        } catch (error: FirebaseFunctionsException) {
            throw when (error.code) {
                FirebaseFunctionsException.Code.NOT_FOUND -> PairingException.NotFound
                FirebaseFunctionsException.Code.FAILED_PRECONDITION -> PairingException.Used
                FirebaseFunctionsException.Code.DEADLINE_EXCEEDED -> PairingException.Expired
                FirebaseFunctionsException.Code.UNAVAILABLE -> PairingException.Offline
                else -> PairingException.Failed
            }
        } catch (error: java.io.IOException) {
            throw PairingException.Offline
        }
        val data = result.getData() as? Map<*, *> ?: throw PairingException.Failed
        val token = data["token"] as? String ?: throw PairingException.Failed
        auth.signInWithCustomToken(token).await()
        return PairedChild(
            name = (data["childName"] as? String).orEmpty(),
            gender = ChildGender.fromStored(data["childGender"] as? String),
            walletToken = data["walletToken"] as? String,
        )
    }

    fun signedIn(): Boolean = auth.currentUser != null

    fun signOut() = auth.signOut()
}

suspend fun readInstallCode(context: Context): String? = suspendCancellableCoroutine { cont ->
    val client = InstallReferrerClient.newBuilder(context).build()
    cont.invokeOnCancellation { runCatching { client.endConnection() } }
    client.startConnection(object : InstallReferrerStateListener {
        override fun onInstallReferrerSetupFinished(responseCode: Int) {
            val code = if (responseCode == InstallReferrerClient.InstallReferrerResponse.OK) {
                codeFromReferrer(runCatching { client.installReferrer.installReferrer }.getOrNull())
            } else {
                null
            }
            runCatching { client.endConnection() }
            if (cont.isActive) cont.resume(code)
        }

        override fun onInstallReferrerServiceDisconnected() {
            if (cont.isActive) cont.resume(null)
        }
    })
}

sealed class PairingException : Exception() {
    data object Invalid : PairingException()
    data object NotFound : PairingException()
    data object Used : PairingException()
    data object Expired : PairingException()
    data object BadEmail : PairingException()
    data object TooMany : PairingException()
    data object WalletClosed : PairingException()
    data object Offline : PairingException()
    data object Failed : PairingException()
}
