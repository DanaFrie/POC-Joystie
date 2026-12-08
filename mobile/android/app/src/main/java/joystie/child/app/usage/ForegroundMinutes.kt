package joystie.child.app.usage

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

data class DayMinutes(val date: String, val minutes: Int)

/**
 * Foreground minutes per local day, from usage events. The launcher, System UI and this app
 * are excluded. A screen-off closes whatever was open. Daily WorkManager backup is still separate.
 * A tap reads 14 local days so a late deal meeting still covers the open week.
 */
object ForegroundMinutes {
    private val dateFormat = DateTimeFormatter.ISO_LOCAL_DATE

    fun lastDays(context: Context, dayCount: Int = 14): List<DayMinutes> {
        if (!UsageAccess.isGranted(context)) return emptyList()
        val stats = context.getSystemService(UsageStatsManager::class.java) ?: return emptyList()
        val zone = ZoneId.systemDefault()
        val today = LocalDate.now(zone)
        val startDay = today.minusDays((dayCount - 1).toLong())
        val start = startDay.atStartOfDay(zone).toInstant().toEpochMilli()
        val end = System.currentTimeMillis()
        val events = stats.queryEvents(start, end)
        val skip = excludedPackages(context)
        val resumed = if (Build.VERSION.SDK_INT >= 29) UsageEvents.Event.ACTIVITY_RESUMED else UsageEvents.Event.MOVE_TO_FOREGROUND
        val paused = if (Build.VERSION.SDK_INT >= 29) UsageEvents.Event.ACTIVITY_PAUSED else UsageEvents.Event.MOVE_TO_BACKGROUND
        val stopped = if (Build.VERSION.SDK_INT >= 29) UsageEvents.Event.ACTIVITY_STOPPED else -1
        val screenOff = if (Build.VERSION.SDK_INT >= 28) UsageEvents.Event.SCREEN_NON_INTERACTIVE else -1

        val openAt = HashMap<String, Long>()
        val totals = HashMap<LocalDate, Long>()
        val event = UsageEvents.Event()
        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            val pkg = event.packageName ?: continue
            val at = event.timeStamp
            when (event.eventType) {
                resumed -> if (pkg !in skip) openAt[pkg] = at
                paused, stopped -> close(openAt, pkg, at, zone, totals)
                screenOff -> if (screenOff != -1) {
                    openAt.keys.toList().forEach { close(openAt, it, at, zone, totals) }
                }
            }
        }
        openAt.keys.toList().forEach { close(openAt, it, end, zone, totals) }

        return (0 until dayCount).map { offset ->
            val day = startDay.plusDays(offset.toLong())
            val minutes = ((totals[day] ?: 0L) / 60_000L).toInt().coerceIn(0, 24 * 60)
            DayMinutes(day.format(dateFormat), minutes)
        }
    }

    private fun close(
        openAt: MutableMap<String, Long>,
        pkg: String,
        end: Long,
        zone: ZoneId,
        totals: MutableMap<LocalDate, Long>,
    ) {
        val start = openAt.remove(pkg) ?: return
        if (end <= start) return
        var cursor = start
        while (cursor < end) {
            val day = Instant.ofEpochMilli(cursor).atZone(zone).toLocalDate()
            val nextMidnight = day.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
            val sliceEnd = minOf(end, nextMidnight)
            totals[day] = (totals[day] ?: 0L) + (sliceEnd - cursor)
            cursor = sliceEnd
        }
    }

    private fun excludedPackages(context: Context): Set<String> {
        val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        val launchers = context.packageManager.queryIntentActivities(home, PackageManager.MATCH_DEFAULT_ONLY)
            .map { it.activityInfo.packageName }
        return launchers.toSet() + setOf("com.android.systemui", "android", context.packageName)
    }
}
