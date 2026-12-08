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

data class PairedChild(val name: String, val gender: ChildGender)

class PairingClient(
    private val functions: FirebaseFunctions = FirebaseFunctions.getInstance("us-central1"),
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
) {
    suspend fun claim(code: String): PairedChild {
        val clean = digitsCode(code) ?: throw PairingException.Invalid
        val result = try {
            functions.getHttpsCallable("claimDevicePairing").call(hashMapOf("code" to clean)).await()
        } catch (error: FirebaseFunctionsException) {
            throw when (error.code) {
                FirebaseFunctionsException.Code.NOT_FOUND -> PairingException.NotFound
                FirebaseFunctionsException.Code.FAILED_PRECONDITION -> PairingException.Used
                FirebaseFunctionsException.Code.DEADLINE_EXCEEDED -> PairingException.Expired
                else -> PairingException.Failed
            }
        }
        val data = result.getData() as? Map<*, *> ?: throw PairingException.Failed
        val token = data["token"] as? String ?: throw PairingException.Failed
        auth.signInWithCustomToken(token).await()
        return PairedChild(
            name = (data["childName"] as? String).orEmpty(),
            gender = ChildGender.fromStored(data["childGender"] as? String),
        )
    }

    fun signedIn(): Boolean = auth.currentUser != null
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
    data object Failed : PairingException()
}
