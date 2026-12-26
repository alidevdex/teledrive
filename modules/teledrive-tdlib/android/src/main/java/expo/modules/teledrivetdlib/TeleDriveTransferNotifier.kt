package expo.modules.teledrivetdlib

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.util.concurrent.ConcurrentHashMap

/**
 * Centralized Android system notification manager shared by both Upload and Download services.
 * Creates channels idempotently, assigns distinct stable IDs per operation, throttles high-frequency
 * progress updates, and wires Cancel / Retry actions back into TeleDriveTdlibModule.
 */
object TeleDriveTransferNotifier {
  const val CHANNEL_PROGRESS_ID = "teledrive_transfer_progress"
  const val CHANNEL_STATUS_ID = "teledrive_transfer_status"
  const val FOREGROUND_SERVICE_NOTIFICATION_ID = 1001

  private const val MIN_PROGRESS_INTERVAL_MS = 450L
  private const val MIN_PROGRESS_DELTA_PCT = 4

  private data class ThrottleEntry(
    val status: String,
    val pct: Int,
    val updatedAtMs: Long,
  )

  private val channelsInitialized = java.util.concurrent.atomic.AtomicBoolean(false)
  private val throttleCache = ConcurrentHashMap<String, ThrottleEntry>()

  fun ensureChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    if (!channelsInitialized.compareAndSet(false, true)) return

    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      ?: return

    val progressChannel = NotificationChannel(
      CHANNEL_PROGRESS_ID,
      "File Transfers (Progress)",
      NotificationManager.IMPORTANCE_LOW
    ).apply {
      description = "Ongoing encrypted uploads and downloads"
      setShowBadge(false)
      enableVibration(false)
      setSound(null, null)
    }

    val statusChannel = NotificationChannel(
      CHANNEL_STATUS_ID,
      "File Transfers (Status)",
      NotificationManager.IMPORTANCE_DEFAULT
    ).apply {
      description = "Completed and failed upload or download alerts"
    }

    manager.createNotificationChannel(progressChannel)
    manager.createNotificationChannel(statusChannel)
  }

  fun hasNotificationPermission(context: Context): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val granted = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS
      ) == PackageManager.PERMISSION_GRANTED
      if (!granted) return false
    }
    return NotificationManagerCompat.from(context).areNotificationsEnabled()
  }

  fun notificationIdFor(operationId: String): Int {
    val hash = operationId.hashCode() and 0x0FFFFFFF
    return 2000 + hash
  }

  fun buildForegroundNotification(
    context: Context,
    title: String,
    body: String,
  ): Notification {
    ensureChannels(context)
    return NotificationCompat.Builder(context, CHANNEL_PROGRESS_ID)
      .setSmallIcon(android.R.drawable.stat_sys_upload)
      .setContentTitle(title)
      .setContentText(body)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(createLaunchIntent(context, "foreground", "transfer"))
      .build()
  }

  fun showOrUpdate(
    context: Context,
    operationId: String,
    direction: String,
    fileName: String,
    status: String,
    progressPct: Int,
    titleText: String,
    statusText: String,
    canRetry: Boolean,
    canCancel: Boolean,
  ): Boolean {
    ensureChannels(context)
    if (!hasNotificationPermission(context)) {
      return false
    }

    val now = System.currentTimeMillis()
    val prev = throttleCache[operationId]
    if (status == "progress" && prev != null && prev.status == "progress") {
      val elapsed = now - prev.updatedAtMs
      val delta = kotlin.math.abs(progressPct - prev.pct)
      if (elapsed < MIN_PROGRESS_INTERVAL_MS && delta < MIN_PROGRESS_DELTA_PCT) {
        return true
      }
    }

    if (status == "cancelled") {
      throttleCache.remove(operationId)
      NotificationManagerCompat.from(context).cancel(notificationIdFor(operationId))
      return true
    }

    throttleCache[operationId] = ThrottleEntry(status, progressPct, now)

    val isOngoing = status == "started" || status == "progress" || status == "waiting_for_wifi"
    val channelId = if (isOngoing) CHANNEL_PROGRESS_ID else CHANNEL_STATUS_ID
    val smallIcon = when {
      status == "completed" -> android.R.drawable.stat_sys_download_done
      status == "failed" -> android.R.drawable.stat_notify_error
      direction == "download" -> android.R.drawable.stat_sys_download
      else -> android.R.drawable.stat_sys_upload
    }

    val builder = NotificationCompat.Builder(context, channelId)
      .setSmallIcon(smallIcon)
      .setContentTitle(titleText.ifBlank { fileName })
      .setContentText(statusText)
      .setSubText(fileName)
      .setOnlyAlertOnce(true)
      .setOngoing(isOngoing)
      .setAutoCancel(!isOngoing)
      .setContentIntent(createLaunchIntent(context, operationId, direction))

    if (isOngoing) {
      val indeterminate = status == "started" || status == "waiting_for_wifi" || progressPct < 0
      val clamped = progressPct.coerceIn(0, 100)
      builder.setProgress(100, if (indeterminate) 0 else clamped, indeterminate)
      if (canCancel) {
        builder.addAction(
          android.R.drawable.ic_menu_close_clear_cancel,
          "Cancel",
          createActionIntent(context, "cancel", operationId, direction)
        )
      }
    } else {
      builder.setProgress(0, 0, false)
      throttleCache.remove(operationId)
      if (status == "failed" && canRetry) {
        builder.addAction(
          android.R.drawable.ic_popup_sync,
          "Retry",
          createActionIntent(context, "retry", operationId, direction)
        )
      }
    }

    val notifManager = NotificationManagerCompat.from(context)
    val notifId = notificationIdFor(operationId)
    if (!isOngoing) {
      notifManager.cancel(notifId)
    }

    return try {
      notifManager.notify(notifId, builder.build())
      true
    } catch (_: SecurityException) {
      false
    }
  }

  fun cancel(context: Context, operationId: String) {
    throttleCache.remove(operationId)
    NotificationManagerCompat.from(context).cancel(notificationIdFor(operationId))
  }

  private fun createLaunchIntent(
    context: Context,
    operationId: String,
    direction: String,
  ): PendingIntent {
    val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?: Intent(context, TeleDriveTransferActionReceiver::class.java)
    launchIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    launchIntent.putExtra("teledrive_operation_id", operationId)
    launchIntent.putExtra("teledrive_direction", direction)
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    return PendingIntent.getActivity(
      context,
      ("open:$operationId").hashCode(),
      launchIntent,
      flags
    )
  }

  private fun createActionIntent(
    context: Context,
    action: String,
    operationId: String,
    direction: String,
  ): PendingIntent {
    val intent = Intent(context, TeleDriveTransferActionReceiver::class.java).apply {
      this.action = TeleDriveTransferActionReceiver.ACTION_TRANSFER_CONTROL
      putExtra(TeleDriveTransferActionReceiver.EXTRA_CONTROL, action)
      putExtra(TeleDriveTransferActionReceiver.EXTRA_OPERATION_ID, operationId)
      putExtra(TeleDriveTransferActionReceiver.EXTRA_DIRECTION, direction)
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    return PendingIntent.getBroadcast(
      context,
      ("$action:$operationId").hashCode(),
      intent,
      flags
    )
  }
}
