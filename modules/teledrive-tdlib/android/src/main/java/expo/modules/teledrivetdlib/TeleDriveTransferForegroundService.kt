package expo.modules.teledrivetdlib

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder

/**
 * Foreground dataSync service keeping active encrypted transfers alive when the
 * user leaves the app, subject to Android battery & background execution policies.
 */
class TeleDriveTransferForegroundService : Service() {
  companion object {
    private const val EXTRA_TITLE = "title"
    private const val EXTRA_BODY = "body"
    private const val ACTION_STOP = "stop"

    fun startOrUpdate(context: Context, title: String, body: String): Boolean {
      val intent = Intent(context, TeleDriveTransferForegroundService::class.java).apply {
        putExtra(EXTRA_TITLE, title)
        putExtra(EXTRA_BODY, body)
      }
      return try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          context.startForegroundService(intent)
        } else {
          context.startService(intent)
        }
        true
      } catch (_: Throwable) {
        // Android 12+ may restrict starting a foreground service from background
        false
      }
    }

    fun stop(context: Context) {
      try {
        val intent = Intent(context, TeleDriveTransferForegroundService::class.java).apply {
          action = ACTION_STOP
        }
        context.stopService(intent)
      } catch (_: Throwable) {
      }
    }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopForegroundCompat()
      stopSelf()
      return START_NOT_STICKY
    }

    val title = intent?.getStringExtra(EXTRA_TITLE) ?: "TeleDrive"
    val body = intent?.getStringExtra(EXTRA_BODY) ?: "Transferring encrypted files..."
    val notification = TeleDriveTransferNotifier.buildForegroundNotification(this, title, body)

    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(
          TeleDriveTransferNotifier.FOREGROUND_SERVICE_NOTIFICATION_ID,
          notification,
          ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        )
      } else {
        startForeground(
          TeleDriveTransferNotifier.FOREGROUND_SERVICE_NOTIFICATION_ID,
          notification
        )
      }
    } catch (_: Throwable) {
      stopSelf()
    }
    return START_NOT_STICKY
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun stopForegroundCompat() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
  }
}
