package joystie.child.app.session

import android.content.Context

/** What the phone remembers after pairing. The Firebase session holds the sign-in. */
class DeviceSession(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    var childName: String
        get() = prefs.getString(KEY_NAME, "").orEmpty()
        set(value) = prefs.edit().putString(KEY_NAME, value).apply()

    var gender: ChildGender
        get() = ChildGender.fromStored(prefs.getString(KEY_GENDER, null))
        set(value) = prefs.edit().putString(KEY_GENDER, when (value) {
            ChildGender.Boy -> "boy"
            ChildGender.Girl -> "girl"
            ChildGender.Unknown -> ""
        }).apply()

    var disclosureAccepted: Boolean
        get() = prefs.getBoolean(KEY_DISCLOSURE, false)
        set(value) = prefs.edit().putBoolean(KEY_DISCLOSURE, value).apply()

    var lastSyncAt: String?
        get() = prefs.getString(KEY_SYNC, null)
        set(value) = prefs.edit().putString(KEY_SYNC, value).apply()

    /** intgr debug only. Lets 000000 open the screens before claimDevicePairing is deployed. */
    var reviewUnlocked: Boolean
        get() = prefs.getBoolean(KEY_REVIEW, false)
        set(value) = prefs.edit().putBoolean(KEY_REVIEW, value).apply()

    /** Epoch millis of the last claimed code. The session ends [SESSION_DAYS] later. */
    var signedInAt: Long
        get() = prefs.getLong(KEY_SIGNED_IN_AT, 0L)
        set(value) = prefs.edit().putLong(KEY_SIGNED_IN_AT, value).apply()

    /** `/wallet?token=` value from claimDevicePairing; expires with the session. */
    var walletToken: String?
        get() = prefs.getString(KEY_WALLET_TOKEN, null)
        set(value) = prefs.edit().putString(KEY_WALLET_TOKEN, value).apply()

    /** Prefills the email field when the session ends. */
    var parentEmail: String
        get() = prefs.getString(KEY_PARENT_EMAIL, "").orEmpty()
        set(value) = prefs.edit().putString(KEY_PARENT_EMAIL, value).apply()

    fun sessionExpired(now: Long = System.currentTimeMillis()): Boolean =
        signedInAt <= 0L || now - signedInAt > SESSION_MS

    /**
     * Ends the sign-in only. Disclosure, the usage-access grant (owned by Android) and the
     * last sync stay, so a new code goes straight back to the wallet.
     */
    fun clearSignIn() {
        prefs.edit()
            .remove(KEY_SIGNED_IN_AT)
            .remove(KEY_WALLET_TOKEN)
            .remove(KEY_REVIEW)
            .apply()
    }

    companion object {
        const val SESSION_DAYS = 10
        private const val SESSION_MS = SESSION_DAYS * 24L * 60 * 60 * 1000
        private const val PREFS = "joystie_device"
        private const val KEY_NAME = "child_name"
        private const val KEY_GENDER = "child_gender"
        private const val KEY_DISCLOSURE = "disclosure_accepted"
        private const val KEY_SYNC = "last_sync_at"
        private const val KEY_REVIEW = "review_unlocked"
        private const val KEY_SIGNED_IN_AT = "signed_in_at"
        private const val KEY_WALLET_TOKEN = "wallet_token"
        private const val KEY_PARENT_EMAIL = "parent_email"
    }
}
