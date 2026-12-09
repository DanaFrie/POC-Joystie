package joystie.child.app.usage

import android.content.Context
import com.google.firebase.functions.FirebaseFunctions
import com.google.firebase.functions.FirebaseFunctionsException
import joystie.child.app.BuildConfig
import kotlinx.coroutines.tasks.await
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.time.ZoneId

sealed class UsageSyncException : Exception() {
    /** The usage-access toggle is off, or the system blocked the read. */
    data object Permission : UsageSyncException()
    /** No route to Firebase: Wi-Fi, mobile data, or a parent control blocking the network. */
    data object Offline : UsageSyncException()
    /** The function refused this phone. */
    data object Denied : UsageSyncException()
    /** Signed out, or the 10-day session ended on the server. The phone asks for a new email code. */
    data object SessionEnded : UsageSyncException()
    data object Failed : UsageSyncException()
}

class UsageSync(
    private val functions: FirebaseFunctions = FirebaseFunctions.getInstance("us-central1"),
) {
    /** Uploads the last 14 local days. The same dates overwrite, so a repeat tap is safe. */
    suspend fun upload(context: Context): String {
        if (!UsageAccess.isGranted(context)) throw UsageSyncException.Permission
        val days = try {
            ForegroundMinutes.lastDays(context)
        } catch (error: SecurityException) {
            throw UsageSyncException.Permission
        }
        val data = call(
            days.map { hashMapOf("date" to it.date, "minutes" to it.minutes) },
            permissionGranted = true,
        )
        val saved = data?.get("saved") as? List<*>
        if (days.isNotEmpty() && saved != null && saved.isEmpty()) throw UsageSyncException.Failed
        return java.time.Instant.now().toString()
    }

    /** Records that the toggle is off, without pretending minutes were sent. */
    suspend fun reportPermissionOff(context: Context) {
        call(emptyList<Map<String, Any>>(), permissionGranted = false)
    }

    private suspend fun call(days: List<Map<String, Any>>, permissionGranted: Boolean): Map<*, *>? {
        val payload = hashMapOf(
            "days" to days,
            "tz" to ZoneId.systemDefault().id,
            "appVersion" to BuildConfig.VERSION_NAME,
            "permissionGranted" to permissionGranted,
        )
        return try {
            functions.getHttpsCallable("ingestDeviceUsage").call(payload).await().getData() as? Map<*, *>
        } catch (error: Exception) {
            throw error.toSyncException()
        }
    }
}

private fun Throwable.toSyncException(): UsageSyncException {
    var current: Throwable? = this
    while (current != null) {
        when (current) {
            is UsageSyncException -> return current
            is FirebaseFunctionsException -> return when (current.code) {
                FirebaseFunctionsException.Code.UNAVAILABLE,
                FirebaseFunctionsException.Code.DEADLINE_EXCEEDED,
                -> UsageSyncException.Offline
                FirebaseFunctionsException.Code.UNAUTHENTICATED -> UsageSyncException.SessionEnded
                FirebaseFunctionsException.Code.PERMISSION_DENIED -> UsageSyncException.Denied
                else -> UsageSyncException.Failed
            }
            is UnknownHostException, is ConnectException, is SocketTimeoutException -> return UsageSyncException.Offline
        }
        current = current.cause
    }
    return UsageSyncException.Failed
}
