package joystie.child.app.usage

import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Process
import android.provider.Settings

object UsageAccess {
    fun isGranted(context: Context): Boolean {
        val appOps = context.getSystemService(AppOpsManager::class.java) ?: return false
        val mode = if (Build.VERSION.SDK_INT >= 29) {
            appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    fun settingsIntent(): Intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    /** Samsung, Xiaomi and the rest hide this permission in different menus. */
    fun brandHint(context: Context): Brand {
        val maker = Build.MANUFACTURER.orEmpty().lowercase()
        return when {
            "samsung" in maker -> Brand.Samsung
            "xiaomi" in maker || "redmi" in maker || "poco" in maker -> Brand.Xiaomi
            else -> Brand.Other
        }
    }

    enum class Brand { Samsung, Xiaomi, Other }
}
