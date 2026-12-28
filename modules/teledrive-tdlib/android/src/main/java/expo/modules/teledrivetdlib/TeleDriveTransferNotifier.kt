package expo.modules.teledrivetdlib

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.util.concurrent.ConcurrentHashMap

/**
 * Centralized Android system notification manager shared by both Upload and Download services.
 * Uses the official monochrome TeleDrive status-bar icon and app launcher large icon,
 * creates channels idempotently, throttles high-frequency progress updates, and wires
 * Pause / Resume / Cancel / Retry actions back into TeleDriveTdlibModule.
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
  @Volatile private var cachedAppLargeIcon: Bitmap? = null

  private fun loadAppLargeIcon(context: Context): Bitmap? {
    cachedAppLargeIcon?.let { if (!it.isRecycled) return it }
    return try {
      val drawable = context.packageManager.getApplicationIcon(context.applicationInfo)
      val bmp = if (drawable is BitmapDrawable && drawable.bitmap != null) {
        drawable.bitmap
      } else {
        val size = 128
        val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        drawable.setBounds(0, 0, size, size)
        drawable.draw(canvas)
        out
      }
      cachedAppLargeIcon = bmp
      bmp
    } catch (_: Throwable) {
      null
    }
  }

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
    val builder = NotificationCompat.Builder(context, CHANNEL_PROGRESS_ID)
      .setSmallIcon(R.drawable.ic_stat_teledrive)
      .setContentTitle(title)
      .setContentText(body)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(createLaunchIntent(context, "foreground", "transfer"))
    loadAppLargeIcon(context)?.let { builder.setLargeIcon(it) }
    return builder.build()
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
    canPause: Boolean = false,
    canResume: Boolean = false,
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

    val isOngoing =
      status == "started" ||
        status == "progress" ||
        status == "waiting_for_wifi" ||
        status == "paused"
    val channelId = if (isOngoing) CHANNEL_PROGRESS_ID else CHANNEL_STATUS_ID

    val builder = NotificationCompat.Builder(context, channelId)
      .setSmallIcon(R.drawable.ic_stat_teledrive)
      .setContentTitle(titleText.ifBlank { fileName })
      .setContentText(statusText)
      .setSubText(fileName)
      .setOnlyAlertOnce(true)
      .setOngoing(isOngoing)
      .setAutoCancel(!isOngoing)
      .setContentIntent(createLaunchIntent(context, operationId, direction))

    loadAppLargeIcon(context)?.let { builder.setLargeIcon(it) }

    if (isOngoing) {
      val indeterminate = status == "started" || status == "waiting_for_wifi" || progressPct < 0
      val clamped = progressPct.coerceIn(0, 100)
      builder.setProgress(100, if (indeterminate) 0 else clamped, indeterminate)
      if (status == "paused" && canResume) {
        builder.addAction(
          android.R.drawable.ic_media_play,
          "Resume",
          createActionIntent(context, "resume", operationId, direction)
        )
      } else if (status != "paused" && canPause) {
        builder.addAction(
          android.R.drawable.ic_media_pause,
          "Pause",
          createActionIntent(context, "pause", operationId, direction)
        )
      }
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
