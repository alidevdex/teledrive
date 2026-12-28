package expo.modules.teledrivetdlib

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

/**
 * Battery- and network-aware Android WorkManager worker for TeleDrive Automatic Upload.
 * Schedules periodic folder checks constrained by Wi-Fi Only (UNMETERED) or CONNECTED
 * and BatteryNotLow so background execution respects Android Doze and mobile-data policies.
 */
class TeleDriveAutoUploadWorker(
  appContext: Context,
  params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

  companion object {
    const val UNIQUE_WORK_NAME = "teledrive_auto_upload_periodic_v1"
    private const val PREFS_NAME = "teledrive_auto_upload_prefs"
    private const val KEY_LAST_WORKER_TRIGGER = "last_worker_trigger_ms"

    fun schedule(context: Context, enabled: Boolean, wifiOnly: Boolean): Boolean {
      val manager = WorkManager.getInstance(context)
      if (!enabled) {
        manager.cancelUniqueWork(UNIQUE_WORK_NAME)
        return true
      }

      val constraints = Constraints.Builder()
        .setRequiredNetworkType(
          if (wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED
        )
        .setRequiresBatteryNotLow(true)
        .build()

      val request = PeriodicWorkRequestBuilder<TeleDriveAutoUploadWorker>(
        15,
        TimeUnit.MINUTES
      )
        .setConstraints(constraints)
        .build()

      manager.enqueueUniquePeriodicWork(
        UNIQUE_WORK_NAME,
        ExistingPeriodicWorkPolicy.UPDATE,
        request
      )
      return true
    }
  }

  override suspend fun doWork(): Result {
    applicationContext
      .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putLong(KEY_LAST_WORKER_TRIGGER, System.currentTimeMillis())
      .apply()

    TeleDriveTdlibModule.emitAutoUploadTrigger("work_manager")
    return Result.success()
  }
}
