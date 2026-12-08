package joystie.child.app.pairing

import android.content.Intent
import android.net.Uri

/** A pairing code is 6 digits, from a typed field, `pair_123456`, or `joystie://pair?code=`. */
fun digitsCode(raw: String?): String? {
    val digits = raw.orEmpty().filter { it.isDigit() }
    return digits.takeIf { it.length == 6 }
}

fun codeFromReferrer(referrer: String?): String? {
    if (referrer.isNullOrBlank()) return null
    val source = referrer.split('&').firstNotNullOfOrNull { part ->
        when {
            part.startsWith("referrer=") -> part.substringAfter("referrer=")
            part.startsWith("pair_") -> part
            else -> null
        }
    } ?: referrer
    return digitsCode(source.substringAfter("pair_", source))
}

fun codeFromIntent(intent: Intent?): String? {
    val data = intent?.data ?: return null
    if (data.host == "sync") return null
    return digitsCode(data.getQueryParameter("code"))
}

fun isSyncLink(intent: Intent?): Boolean = intent?.data?.host == "sync"

fun isOurLink(intent: Intent?, scheme: String): Boolean {
    val data: Uri = intent?.data ?: return false
    return data.scheme == scheme
}
