package expo.modules.teledrivetdlib

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Receives notification button taps (Cancel / Retry) and forwards them into
 * TeleDriveTdlibModule's event bus so active upload/download services react immediately.
 */
class TeleDriveTransferActionReceiver : BroadcastReceiver() {
  companion object {
    const val ACTION_TRANSFER_CONTROL = "expo.modules.teledrivetdlib.TRANSFER_CONTROL"
    const val EXTRA_CONTROL = "control"
    const val EXTRA_OPERATION_ID = "operationId"
    const val EXTRA_DIRECTION = "direction"
  }

  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != ACTION_TRANSFER_CONTROL) return
    val control = intent.getStringExtra(EXTRA_CONTROL) ?: return
    val operationId = intent.getStringExtra(EXTRA_OPERATION_ID) ?: return
    val direction = intent.getStringExtra(EXTRA_DIRECTION) ?: "upload"
    TeleDriveTdlibModule.emitNotificationAction(control, operationId, direction)
  }
}
