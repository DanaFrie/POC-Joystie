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

    private companion object {
        const val PREFS = "joystie_device"
        const val KEY_NAME = "child_name"
        const val KEY_GENDER = "child_gender"
        const val KEY_DISCLOSURE = "disclosure_accepted"
        const val KEY_SYNC = "last_sync_at"
        const val KEY_REVIEW = "review_unlocked"
    }
}
