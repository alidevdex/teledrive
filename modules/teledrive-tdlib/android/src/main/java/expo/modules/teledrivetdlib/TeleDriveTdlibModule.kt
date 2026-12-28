package expo.modules.teledrivetdlib

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import androidx.documentfile.provider.DocumentFile
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.drinkless.tdlib.JsonClient
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.security.KeyStore
import java.security.SecureRandom
import java.util.Locale
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Native Android TDLib integration boundary for TeleDrive.
 *
 * Uses official TDLib JSON/JNI interface (`libtdjsonjava.so` + `org.drinkless.tdlib.JsonClient`)
 * built from https://github.com/tdlib/td for Android ABIs (arm64-v8a, armeabi-v7a, x86_64).
 * Never logs authentication codes, 2FA passwords, or TDLib session secrets.
 */
class TeleDriveTdlibModule : Module() {
  companion object {
    private const val TDLIB_WRAP_KEY_ALIAS = "teledrive_tdlib_db_wrap_v1"
    private const val ANDROID_KEYSTORE = "AndroidKeyStore"
    private const val AES_GCM_TRANSFORMATION = "AES/GCM/NoPadding"
    private const val GCM_IV_LENGTH_BYTES = 12
    private const val GCM_TAG_LENGTH_BITS = 128

    private val tdlibLoaded: Boolean by lazy {
      try {
        System.loadLibrary("tdjsonjava")
        true
      } catch (_: UnsatisfiedLinkError) {
        false
      }
    }

    private val requestSeq = AtomicLong(1L)
    private val pendingRequests = ConcurrentHashMap<Long, CompletableFuture<JSONObject>>()
    private val pendingMessageSends = ConcurrentHashMap<Long, CompletableFuture<JSONObject>>()
    private val trackedUploadFileIds = ConcurrentHashMap.newKeySet<Int>()
    private val trackedDownloadFileIds = ConcurrentHashMap.newKeySet<Int>()
    private val uploadFileKeyByTdId = ConcurrentHashMap<Int, String>()
    private val downloadKeyByTdId = ConcurrentHashMap<Int, String>()
    private val pendingUploadMsgByPath = ConcurrentHashMap<String, Pair<Long, Long>>()
    private val activeDownloadTdIdByKey = ConcurrentHashMap<String, Int>()

    fun emitNotificationAction(control: String, operationId: String, direction: String) {
      try {
        moduleInstance?.sendEvent(
          "onTransferNotificationAction",
          mapOf(
            "action" to control,
            "operationId" to operationId,
            "direction" to direction
          )
        )
      } catch (_: Throwable) {
      }
    }

    private data class AuthWaiter(
      val predicate: (String) -> Boolean,
      val future: CompletableFuture<String>,
    )

    private val authWaiters = CopyOnWriteArrayList<AuthWaiter>()

    @Volatile
    private var clientId: Int = 0

    @Volatile
    private var currentAuthState: String = "authorizationStateWaitTdlibParameters"

    @Volatile
    private var currentTdConnectionState: String = "connectionStateReady"

    @Volatile
    private var cachedStorageChannelId: String? = null

    @Volatile
    private var cachedStorageChannelTitle: String? = null

    @Volatile
    private var lastConnectedAtMs: Long? = null

    private val receiverStarted = AtomicBoolean(false)
    private val clientInitLock = Any()
    private val authInitLock = Any()
    private var moduleInstance: TeleDriveTdlibModule? = null
    private const val REQ_PICK_AUTO_UPLOAD_FOLDER = 49102
    @Volatile private var pendingFolderPick: CompletableFuture<Map<String, Any?>?>? = null

    fun emitAutoUploadTrigger(source: String) {
      try {
        moduleInstance?.sendEvent(
          "onAutoUploadTrigger",
          mapOf("source" to source, "timestamp" to System.currentTimeMillis().toDouble())
        )
      } catch (_: Throwable) {
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("TeleDriveTdlib")

    Events(
      "onAuthStateChanged",
      "onTransferProgress",
      "onTransferNotificationAction",
      "onAutoUploadTrigger"
    )

    OnCreate {
      moduleInstance = this@TeleDriveTdlibModule
    }

    OnDestroy {
      if (moduleInstance === this@TeleDriveTdlibModule) {
        moduleInstance = null
      }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQ_PICK_AUTO_UPLOAD_FOLDER) return@OnActivityResult
      val future = pendingFolderPick ?: return@OnActivityResult
      pendingFolderPick = null
      if (payload.resultCode != Activity.RESULT_OK) {
        future.complete(null)
        return@OnActivityResult
      }
      val treeUri = payload.data?.data
      if (treeUri == null) {
        future.complete(null)
        return@OnActivityResult
      }
      val ctx = appContext.reactContext
      if (ctx == null) {
        future.complete(null)
        return@OnActivityResult
      }
      try {
        val takeFlags = (payload.data?.flags ?: 0) and Intent.FLAG_GRANT_READ_URI_PERMISSION
        ctx.contentResolver.takePersistableUriPermission(
          treeUri,
          if (takeFlags != 0) takeFlags else Intent.FLAG_GRANT_READ_URI_PERMISSION
        )
        val doc = DocumentFile.fromTreeUri(ctx, treeUri)
        val displayName = doc?.name?.takeIf { it.isNotBlank() }
          ?: treeUri.lastPathSegment?.substringAfterLast(':')?.substringAfterLast('/')
          ?: "Selected Folder"
        future.complete(
          mapOf(
            "uri" to treeUri.toString(),
            "name" to displayName,
            "grantedAt" to System.currentTimeMillis().toDouble()
          )
        )
      } catch (t: Throwable) {
        future.completeExceptionally(t)
      }
    }

    AsyncFunction("isAvailable") {
      tdlibLoaded
    }

    AsyncFunction("getConnectionState") {
      runBlocking(Dispatchers.IO) {
        buildConnectionStateMap(attemptAutoRestore = true)
      }
    }

    AsyncFunction("reconnect") {
      requireTdlibReady()
      runBlocking(Dispatchers.IO) {
        tryAutoRestoreSession()
        if (currentAuthState == "authorizationStateReady") {
          try {
            sendRequest(
              JSONObject()
                .put("@type", "setNetworkType")
                .put("type", JSONObject().put("@type", "networkTypeOther")),
              5_000L
            )
          } catch (_: Throwable) {
          }
        }
        buildConnectionStateMap(attemptAutoRestore = false)
      }
    }

    AsyncFunction("copyToClipboard") { text: String ->
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      val manager = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        ?: return@AsyncFunction false
      manager.setPrimaryClip(ClipData.newPlainText("TeleDrive", text))
      true
    }

    AsyncFunction("initializeSession") { apiId: Int, apiHash: String ->
      require(apiId > 0 && apiHash.isNotBlank()) { "Valid Telegram API credentials required" }
      requireTdlibReady()
      runBlocking(Dispatchers.IO) {
        initializeSessionInternal(apiId, apiHash.trim(), persistCreds = true)
      }
    }

    AsyncFunction("sendPhoneNumber") { phoneNumber: String ->
      require(phoneNumber.isNotBlank()) { "Phone number is required" }
      requireTdlibReady()
      runBlocking(Dispatchers.IO) {
        ensureClientActive()
        val settings = JSONObject()
          .put("@type", "phoneNumberAuthenticationSettings")
          .put("allow_flash_call", false)
          .put("allow_missed_call", false)
          .put("is_current_phone_number", false)
          .put("has_unknown_phone_number", false)
          .put("allow_sms_retriever_api", false)

        val request = JSONObject()
          .put("@type", "setAuthenticationPhoneNumber")
          .put("phone_number", phoneNumber.trim())
          .put("settings", settings)

        sendRequest(request, 30_000L)

        // Wait briefly for TDLib to advance auth state to code/password/ready
        if (currentAuthState == "authorizationStateWaitPhoneNumber") {
          waitForAuthState(10_000L) {
            it == "authorizationStateWaitCode" ||
              it == "authorizationStateWaitPassword" ||
              it == "authorizationStateReady" ||
              it == "authorizationStateWaitEmailCode" ||
              it == "authorizationStateWaitEmailAddress"
          }
        }
      }
    }

    AsyncFunction("submitAuthCode") { code: String ->
      require(code.isNotBlank()) { "Verification code is required" }
      requireTdlibReady()
      runBlocking(Dispatchers.IO) {
        ensureClientActive()
        val request = JSONObject()
          .put("@type", "checkAuthenticationCode")
          .put("code", code.trim())

        sendRequest(request, 30_000L)

        if (currentAuthState == "authorizationStateWaitCode") {
          val nextState = waitForAuthState(15_000L) {
            it != "authorizationStateWaitCode"
          }
          if (nextState == "authorizationStateWaitRegistration") {
            throw IllegalArgumentException(
              "This phone number is not registered on Telegram. Register via the official Telegram app first."
            )
          }
        } else if (currentAuthState == "authorizationStateWaitRegistration") {
          throw IllegalArgumentException(
            "This phone number is not registered on Telegram. Register via the official Telegram app first."
          )
        }
      }
    }

    AsyncFunction("submitPassword") { password: String ->
      require(password.isNotEmpty()) { "2FA password is required" }
      requireTdlibReady()
      runBlocking(Dispatchers.IO) {
        ensureClientActive()
        val request = JSONObject()
          .put("@type", "checkAuthenticationPassword")
          .put("password", password)

        sendRequest(request, 30_000L)

        if (currentAuthState == "authorizationStateWaitPassword") {
          waitForAuthState(15_000L) { it == "authorizationStateReady" }
        }
      }
    }

    AsyncFunction("logout") {
      requireTdlibReady()
      runBlocking(Dispatchers.IO) {
        try {
          if (clientId != 0 && currentAuthState != "authorizationStateClosed") {
            sendRequest(JSONObject().put("@type", "logOut"), 15_000L)
            if (currentAuthState != "authorizationStateClosed") {
              try {
                waitForAuthState(8_000L) { it == "authorizationStateClosed" }
              } catch (_: Throwable) {
              }
            }
          }
        } finally {
          cachedStorageChannelId = null
          clearPersistedSessionMetadata()
          synchronized(clientInitLock) {
            clientId = 0
            currentAuthState = "authorizationStateWaitTdlibParameters"
          }
        }
      }
    }

    AsyncFunction("findExistingStorageChannel") { title: String ->
      require(title.isNotBlank()) { "Channel title required" }
      requireTdlibReady()
      requireAuthorized()
      runBlocking(Dispatchers.IO) {
        try {
          sendRequest(
            JSONObject()
              .put("@type", "loadChats")
              .put("chat_list", JSONObject().put("@type", "chatListMain"))
              .put("limit", 100),
            10_000L
          )
        } catch (_: Throwable) {
          // 404 means all chats are already loaded
        }

        val candidateIds = LinkedHashSet<Long>()
        val mainChats = sendRequest(
          JSONObject()
            .put("@type", "getChats")
            .put("chat_list", JSONObject().put("@type", "chatListMain"))
            .put("limit", 100),
          15_000L
        )
        mainChats.optJSONArray("chat_ids")?.let { arr ->
          for (i in 0 until arr.length()) {
            candidateIds.add(arr.getLong(i))
          }
        }

        try {
          val searched = sendRequest(
            JSONObject()
              .put("@type", "searchChats")
              .put("query", title)
              .put("limit", 25),
            10_000L
          )
          searched.optJSONArray("chat_ids")?.let { arr ->
            for (i in 0 until arr.length()) {
              candidateIds.add(arr.getLong(i))
            }
          }
        } catch (_: Throwable) {
        }

        for (chatId in candidateIds) {
          val info = inspectChannelIfMatching(chatId, expectedTitle = title)
          if (info != null &&
            info["isPrivate"] == true &&
            info["hasPublicUsername"] == false &&
            info["accessible"] == true
          ) {
            cachedStorageChannelId = chatId.toString()
            return@runBlocking info
          }
        }
        null
      }
    }

    AsyncFunction("createPrivateStorageChannel") { title: String, description: String ->
      require(title.isNotBlank()) { "Channel title required" }
      require(description.isNotBlank()) { "Channel description required" }
      requireTdlibReady()
      requireAuthorized()
      runBlocking(Dispatchers.IO) {
        val created = sendRequest(
          JSONObject()
            .put("@type", "createNewSupergroupChat")
            .put("title", title)
            .put("is_forum", false)
            .put("is_channel", true)
            .put("description", description)
            .put("message_auto_delete_time", 0)
            .put("for_import", false),
          30_000L
        )
        val chatId = created.getLong("id")
        val info = inspectChannelIfMatching(chatId, expectedTitle = null)
          ?: throw IllegalStateException("Created channel failed verification")
        cachedStorageChannelId = chatId.toString()
        info
      }
    }

    AsyncFunction("verifyPrivateChannel") { channelId: String ->
      require(channelId.isNotBlank()) { "Channel ID required" }
      requireTdlibReady()
      requireAuthorized()
      runBlocking(Dispatchers.IO) {
        val parsedId = channelId.toLongOrNull() ?: return@runBlocking null
        val info = inspectChannelIfMatching(parsedId, expectedTitle = null) ?: return@runBlocking null
        if (info["accessible"] == true && info["isPrivate"] == true) {
          cachedStorageChannelId = parsedId.toString()
        }
        info
      }
    }

    AsyncFunction("sendEncryptedFile") { chatId: String, encryptedFilePath: String, caption: String ->
      val artifact = File(Uri.decode(encryptedFilePath.removePrefix("file://").trim()))
      require(artifact.exists() && artifact.isFile) { "Encrypted artifact does not exist" }
      require(chatId.isNotBlank()) { "Storage channel ID required" }
      val targetChatId = chatId.toLongOrNull()
        ?: throw IllegalArgumentException("Invalid storage channel ID")
      requireTdlibReady()
      requireAuthorized()
      runBlocking(Dispatchers.IO) {
        val doc = JSONObject()
          .put("@type", "inputDocument")
          .put(
            "document",
            JSONObject()
              .put("@type", "inputFileLocal")
              .put("path", artifact.absolutePath)
          )
          .put("disable_content_type_detection", true)

        val content = JSONObject()
          .put("@type", "inputMessageDocument")
          .put("document", doc)
          .put(
            "caption",
            JSONObject()
              .put("@type", "formattedText")
              .put("text", caption)
          )

        val sendReq = JSONObject()
          .put("@type", "sendMessage")
          .put("chat_id", targetChatId)
          .put("input_message_content", content)

        val pendingMsg = sendRequest(sendReq, 30_000L)
        val pendingMsgId = pendingMsg.getLong("id")
        val tdFileId = extractDocumentFile(pendingMsg)?.optInt("id", 0) ?: 0
        if (tdFileId > 0) {
          trackedUploadFileIds.add(tdFileId)
          uploadFileKeyByTdId[tdFileId] = artifact.absolutePath
        }
        pendingUploadMsgByPath[artifact.absolutePath] = targetChatId to pendingMsgId

        val sendingState = pendingMsg.optJSONObject("sending_state")?.optString("@type", "")
        val finalMsg = if (sendingState.isNullOrEmpty()) {
          pendingUploadMsgByPath.remove(artifact.absolutePath)
          if (tdFileId > 0) {
            trackedUploadFileIds.remove(tdFileId)
            uploadFileKeyByTdId.remove(tdFileId)
          }
          pendingMsg
        } else {
          val sendFuture = CompletableFuture<JSONObject>()
          pendingMessageSends[pendingMsgId] = sendFuture
          try {
            sendFuture.get(15, TimeUnit.MINUTES)
          } finally {
            pendingMessageSends.remove(pendingMsgId)
            pendingUploadMsgByPath.remove(artifact.absolutePath)
            if (tdFileId > 0) {
              trackedUploadFileIds.remove(tdFileId)
              uploadFileKeyByTdId.remove(tdFileId)
            }
          }
        }

        val finalDocFile = extractDocumentFile(finalMsg)
          ?: throw IllegalStateException("Uploaded message missing document file descriptor")
        val remoteId = finalDocFile.optJSONObject("remote")?.optString("id", "").orEmpty()
        val resolvedFileId = remoteId.ifBlank { finalDocFile.optInt("id", 0).toString() }

        mapOf(
          "messageId" to finalMsg.getLong("id").toDouble(),
          "fileId" to resolvedFileId
        )
      }
    }

    AsyncFunction("downloadFile") { fileId: String, destinationPath: String ->
      require(fileId.isNotBlank() && destinationPath.isNotBlank()) {
        "Valid fileId and destination required"
      }
      requireTdlibReady()
      requireAuthorized()
      runBlocking(Dispatchers.IO) {
        val numericId = fileId.toIntOrNull()
        val tdFileId = if (numericId != null && numericId > 0) {
          numericId
        } else {
          val remoteFile = sendRequest(
            JSONObject()
              .put("@type", "getRemoteFile")
              .put("remote_file_id", fileId),
            20_000L
          )
          remoteFile.getInt("id")
        }

        trackedDownloadFileIds.add(tdFileId)
        downloadKeyByTdId[tdFileId] = fileId
        activeDownloadTdIdByKey[fileId] = tdFileId
        try {
          val downloaded = sendRequest(
            JSONObject()
              .put("@type", "downloadFile")
              .put("file_id", tdFileId)
              .put("priority", 32)
              .put("offset", 0)
              .put("limit", 0)
              .put("synchronous", true),
            15 * 60 * 1000L
          )

          val local = downloaded.optJSONObject("local")
            ?: throw IllegalStateException("Downloaded file missing local descriptor")
          val completed = local.optBoolean("is_downloading_completed", false)
          val srcPath = local.optString("path", "").trim()
          if (!completed || srcPath.isEmpty()) {
            throw IllegalStateException("File download did not complete")
          }

          val srcFile = File(srcPath)
          if (!srcFile.exists() || !srcFile.isFile) {
            throw IllegalStateException("Downloaded cache file not found")
          }

          val destFile = File(destinationPath.removePrefix("file://").trim())
          destFile.parentFile?.mkdirs()
          val tempDest = File(destFile.parentFile, "${destFile.name}.tmp")
          FileInputStream(srcFile).use { input ->
            FileOutputStream(tempDest).use { output ->
              input.copyTo(output, bufferSize = 64 * 1024)
            }
          }
          if (destFile.exists()) destFile.delete()
          check(tempDest.renameTo(destFile)) { "Failed to commit downloaded artifact" }
          destFile.absolutePath
        } finally {
          trackedDownloadFileIds.remove(tdFileId)
          downloadKeyByTdId.remove(tdFileId)
          activeDownloadTdIdByKey.remove(fileId)
        }
      }
    }

    AsyncFunction("cancelTransfer") { transferId: String ->
      requireTdlibReady()
      runBlocking(Dispatchers.IO) {
        val cleanKey = transferId.removePrefix("file://").trim()
        val pendingUpload = pendingUploadMsgByPath[cleanKey]
        if (pendingUpload != null) {
          val (chatId, msgId) = pendingUpload
          pendingMessageSends.remove(msgId)?.completeExceptionally(
            IllegalStateException("CANCELLED")
          )
          try {
            sendRequest(
              JSONObject()
                .put("@type", "deleteMessages")
                .put("chat_id", chatId)
                .put("message_ids", JSONArray().put(msgId))
                .put("revoke", true),
              5_000L
            )
          } catch (_: Throwable) {
          }
          return@runBlocking true
        }

        val mappedDownloadTdId = activeDownloadTdIdByKey[transferId]
        val tdFileId = mappedDownloadTdId ?: transferId.toIntOrNull() ?: return@runBlocking false
        if (tdFileId <= 0) return@runBlocking false
        try {
          sendRequest(
            JSONObject()
              .put("@type", "cancelDownloadFile")
              .put("file_id", tdFileId)
              .put("only_if_pending", false),
            5_000L
          )
          true
        } catch (_: Throwable) {
          try {
            sendRequest(
              JSONObject()
                .put("@type", "cancelPreliminaryUploadFile")
                .put("file_id", tdFileId),
              5_000L
            )
            true
          } catch (_: Throwable) {
            false
          }
        }
      }
    }

    AsyncFunction("checkTransferNotificationPermission") {
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      TeleDriveTransferNotifier.hasNotificationPermission(ctx)
    }

    AsyncFunction("showTransferNotification") { payload: Map<String, Any?> ->
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      val operationId = (payload["operationId"] as? String).orEmpty()
      if (operationId.isBlank()) return@AsyncFunction false
      val direction = (payload["direction"] as? String) ?: "upload"
      val fileName = (payload["fileName"] as? String) ?: "File"
      val status = (payload["status"] as? String) ?: "started"
      val progressPct = ((payload["progressPct"] as? Number)?.toInt()) ?: -1
      val titleText = (payload["titleText"] as? String) ?: fileName
      val statusText = (payload["statusText"] as? String).orEmpty()
      val canRetry = (payload["canRetry"] as? Boolean) ?: false
      val canCancel = (payload["canCancel"] as? Boolean) ?: false
      val canPause = (payload["canPause"] as? Boolean) ?: false
      val canResume = (payload["canResume"] as? Boolean) ?: false

      TeleDriveTransferNotifier.showOrUpdate(
        context = ctx,
        operationId = operationId,
        direction = direction,
        fileName = fileName,
        status = status,
        progressPct = progressPct,
        titleText = titleText,
        statusText = statusText,
        canRetry = canRetry,
        canCancel = canCancel,
        canPause = canPause,
        canResume = canResume,
      )
    }

    AsyncFunction("cancelTransferNotification") { operationId: String ->
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      TeleDriveTransferNotifier.cancel(ctx, operationId)
      true
    }

    AsyncFunction("setBackgroundTransferService") { activeCount: Int, title: String, body: String ->
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      if (activeCount > 0) {
        TeleDriveTransferForegroundService.startOrUpdate(ctx, title, body)
      } else {
        TeleDriveTransferForegroundService.stop(ctx)
        true
      }
    }

    AsyncFunction("saveFileToDownloads") { sourcePath: String, fileName: String, mimeType: String ->
      val ctx = appContext.reactContext
        ?: throw IllegalStateException("React context unavailable")
      val cleanPath = Uri.decode(sourcePath.removePrefix("file://").trim())
      val srcFile = File(cleanPath)
      require(srcFile.exists() && srcFile.isFile) { "Decrypted source file does not exist" }

      val safeName = fileName.trim().ifBlank { srcFile.name }.replace(Regex("[\\\\/:*?\"<>|]"), "_")
      val ext = safeName.substringAfterLast('.', "").lowercase(Locale.US)
      val resolvedMime = mimeType.trim().ifBlank {
        MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "application/octet-stream"
      }

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val values = ContentValues().apply {
          put(MediaStore.Downloads.DISPLAY_NAME, safeName)
          put(MediaStore.Downloads.MIME_TYPE, resolvedMime)
          put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/TeleDrive")
          put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val resolver = ctx.contentResolver
        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
          ?: throw IllegalStateException("Could not create entry in Downloads")
        try {
          resolver.openOutputStream(uri)?.use { out ->
            FileInputStream(srcFile).use { input ->
              input.copyTo(out, 64 * 1024)
            }
          } ?: throw IllegalStateException("Could not open Downloads output stream")
          values.clear()
          values.put(MediaStore.Downloads.IS_PENDING, 0)
          resolver.update(uri, values, null, null)
          uri.toString()
        } catch (t: Throwable) {
          resolver.delete(uri, null, null)
          throw t
        }
      } else {
        @Suppress("DEPRECATION")
        val baseDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
        val targetDir = File(baseDir, "TeleDrive").apply { mkdirs() }
        var dest = File(targetDir, safeName)
        var suffix = 1
        while (dest.exists()) {
          val stem = safeName.substringBeforeLast('.', safeName)
          val dotExt = if (safeName.contains('.')) ".${safeName.substringAfterLast('.')}" else ""
          dest = File(targetDir, "${stem}_$suffix$dotExt")
          suffix += 1
        }
        FileInputStream(srcFile).use { input ->
          FileOutputStream(dest).use { out ->
            input.copyTo(out, 64 * 1024)
          }
        }
        dest.absolutePath
      }
    }

    AsyncFunction("openLocalFile") { filePath: String, mimeType: String ->
      val ctx = appContext.reactContext
        ?: throw IllegalStateException("React context unavailable")
      val cleanPath = Uri.decode(filePath.removePrefix("file://").trim())
      val file = File(cleanPath)
      require(file.exists() && file.isFile) { "File does not exist" }

      val ext = file.name.substringAfterLast('.', "").lowercase(Locale.US)
      val resolvedMime = mimeType.trim().ifBlank {
        MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "*/*"
      }
      val contentUri = FileProvider.getUriForFile(
        ctx,
        "${ctx.packageName}.FileSystemFileProvider",
        file
      )
      val viewIntent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(contentUri, resolvedMime)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      val chooser = Intent.createChooser(viewIntent, file.name).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      ctx.startActivity(chooser)
      true
    }

    AsyncFunction("shareLocalFile") { filePath: String, mimeType: String ->
      val ctx = appContext.reactContext
        ?: throw IllegalStateException("React context unavailable")
      val cleanPath = Uri.decode(filePath.removePrefix("file://").trim())
      val file = File(cleanPath)
      require(file.exists() && file.isFile) { "File does not exist" }

      val ext = file.name.substringAfterLast('.', "").lowercase(Locale.US)
      val resolvedMime = mimeType.trim().ifBlank {
        MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "*/*"
      }
      val contentUri = FileProvider.getUriForFile(
        ctx,
        "${ctx.packageName}.FileSystemFileProvider",
        file
      )
      val shareIntent = Intent(Intent.ACTION_SEND).apply {
        type = resolvedMime
        putExtra(Intent.EXTRA_STREAM, contentUri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      val chooser = Intent.createChooser(shareIntent, file.name).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      ctx.startActivity(chooser)
      true
    }

    AsyncFunction("pickAutoUploadFolder") {
      val activity = appContext.currentActivity
        ?: throw IllegalStateException("Foreground activity required to pick a folder")
      val future = CompletableFuture<Map<String, Any?>?>()
      pendingFolderPick?.cancel(true)
      pendingFolderPick = future

      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
        addFlags(
          Intent.FLAG_GRANT_READ_URI_PERMISSION or
            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or
            Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
        )
      }
      activity.startActivityForResult(intent, REQ_PICK_AUTO_UPLOAD_FOLDER)
      try {
        future.get(5, TimeUnit.MINUTES)
      } catch (_: Throwable) {
        pendingFolderPick = null
        null
      }
    }

    AsyncFunction("listPersistedFolderPermissions") {
      val ctx = appContext.reactContext ?: return@AsyncFunction emptyList<String>()
      ctx.contentResolver.persistedUriPermissions
        .filter { it.isReadPermission }
        .map { it.uri.toString() }
    }

    AsyncFunction("releasePersistedFolderPermission") { treeUri: String ->
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      try {
        ctx.contentResolver.releasePersistableUriPermission(
          Uri.parse(treeUri),
          Intent.FLAG_GRANT_READ_URI_PERMISSION
        )
        true
      } catch (_: Throwable) {
        false
      }
    }

    AsyncFunction("scanDocumentTreeFiles") { treeUri: String ->
      val ctx = appContext.reactContext
        ?: return@AsyncFunction mapOf("permissionRevoked" to false, "files" to emptyList<Map<String, Any?>>())
      val uri = Uri.parse(treeUri)
      val hasPersisted = ctx.contentResolver.persistedUriPermissions.any {
        it.isReadPermission && it.uri == uri
      }
      val root = try {
        DocumentFile.fromTreeUri(ctx, uri)
      } catch (_: Throwable) {
        null
      }
      if (!hasPersisted || root == null || !root.exists() || !root.canRead()) {
        return@AsyncFunction mapOf(
          "permissionRevoked" to true,
          "files" to emptyList<Map<String, Any?>>()
        )
      }

      val results = mutableListOf<Map<String, Any?>>()
      fun walk(dir: DocumentFile, prefix: String) {
        for (child in dir.listFiles()) {
          val childName = child.name ?: continue
          if (childName.startsWith(".")) continue
          if (child.isDirectory) {
            walk(child, if (prefix.isEmpty()) childName else "$prefix/$childName")
          } else if (child.isFile && child.canRead()) {
            val size = child.length()
            if (size <= 0L) continue
            results.add(
              mapOf(
                "uri" to child.uri.toString(),
                "name" to childName,
                "sizeBytes" to size.toDouble(),
                "lastModified" to child.lastModified().toDouble(),
                "mimeType" to (child.type ?: "application/octet-stream"),
                "relativePath" to if (prefix.isEmpty()) childName else "$prefix/$childName"
              )
            )
          }
        }
      }
      walk(root, "")
      mapOf(
        "permissionRevoked" to false,
        "files" to results
      )
    }

    AsyncFunction("stageContentUriToCache") { contentUri: String, destPath: String ->
      val ctx = appContext.reactContext
        ?: throw IllegalStateException("React context unavailable")
      val cleanDest = Uri.decode(destPath.removePrefix("file://").trim())
      val destFile = File(cleanDest)
      destFile.parentFile?.mkdirs()
      val tempDest = File(destFile.parentFile, "${destFile.name}.tmp")
      try {
        ctx.contentResolver.openInputStream(Uri.parse(contentUri))?.use { input ->
          FileOutputStream(tempDest).use { out ->
            input.copyTo(out, 64 * 1024)
          }
        } ?: throw IllegalStateException("Could not open selected file URI")
        if (destFile.exists()) destFile.delete()
        check(tempDest.renameTo(destFile)) { "Failed to stage file into cache" }
        destFile.absolutePath
      } catch (t: Throwable) {
        tempDest.delete()
        throw t
      }
    }

    AsyncFunction("scheduleAutoUploadWork") { enabled: Boolean, wifiOnly: Boolean ->
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      TeleDriveAutoUploadWorker.schedule(ctx, enabled, wifiOnly)
    }

    AsyncFunction("configureProxy") { enabled: Boolean, proxyType: String, host: String, port: Int, secret: String ->
      requireTdlibReady()
      runBlocking(Dispatchers.IO) {
        ensureClientActive()
        if (!enabled) {
          sendRequest(JSONObject().put("@type", "disableProxy"), 10_000L)
          return@runBlocking mapOf("applied" to true, "enabled" to false)
        }
        require(host.isNotBlank() && port in 1..65535) { "Valid proxy host and port required" }
        val proxyObj = buildTdProxyObject(proxyType, host.trim(), port, secret.trim())
        val added = sendRequest(
          JSONObject()
            .put("@type", "addProxy")
            .put("proxy", proxyObj)
            .put("enable", true)
            .put("comment", "TeleDrive"),
          15_000L
        )
        mapOf(
          "applied" to true,
          "enabled" to added.optBoolean("is_enabled", true),
          "proxyId" to added.optInt("id", 0)
        )
      }
    }

    AsyncFunction("pingProxy") { proxyType: String, host: String, port: Int, secret: String ->
      requireTdlibReady()
      require(host.isNotBlank() && port in 1..65535) { "Valid proxy host and port required" }
      runBlocking(Dispatchers.IO) {
        ensureClientActive()
        val proxyObj = buildTdProxyObject(proxyType, host.trim(), port, secret.trim())
        val res = sendRequest(
          JSONObject()
            .put("@type", "pingProxy")
            .put("proxy", proxyObj),
          15_000L
        )
        val seconds = res.optDouble("seconds", -1.0)
        if (seconds < 0) -1.0 else kotlin.math.round(seconds * 1000.0)
      }
    }

    AsyncFunction("updateChannelTitle") { channelId: String, title: String ->
      val cleanTitle = title.trim()
      require(cleanTitle.isNotEmpty()) { "Channel name is required" }
      val chatId = channelId.toLongOrNull() ?: throw IllegalArgumentException("Invalid channel ID")
      requireTdlibReady()
      requireAuthorized()
      runBlocking(Dispatchers.IO) {
        sendRequest(
          JSONObject()
            .put("@type", "setChatTitle")
            .put("chat_id", chatId)
            .put("title", cleanTitle),
          15_000L
        )
        cachedStorageChannelId = channelId
        cachedStorageChannelTitle = cleanTitle
        inspectChannelIfMatching(chatId, expectedTitle = null)
          ?: throw IllegalStateException("Channel updated but could not reload details")
      }
    }

    AsyncFunction("updateChannelPhoto") { channelId: String, imagePath: String ->
      val cleanPath = imagePath.removePrefix("file://").trim()
      val photoFile = File(cleanPath)
      require(photoFile.exists() && photoFile.isFile) { "Selected photo file does not exist" }
      val chatId = channelId.toLongOrNull() ?: throw IllegalArgumentException("Invalid channel ID")
      requireTdlibReady()
      requireAuthorized()
      runBlocking(Dispatchers.IO) {
        sendRequest(
          JSONObject()
            .put("@type", "setChatPhoto")
            .put("chat_id", chatId)
            .put(
              "photo",
              JSONObject()
                .put("@type", "inputChatPhotoStatic")
                .put(
                  "photo",
                  JSONObject()
                    .put("@type", "inputFileLocal")
                    .put("path", photoFile.absolutePath)
                )
            ),
          30_000L
        )
        inspectChannelIfMatching(chatId, expectedTitle = null)
          ?: throw IllegalStateException("Channel photo updated but could not reload details")
      }
    }

    AsyncFunction("deleteStorageChannel") { channelId: String ->
      val chatId = channelId.toLongOrNull() ?: throw IllegalArgumentException("Invalid channel ID")
      requireTdlibReady()
      requireAuthorized()
      runBlocking(Dispatchers.IO) {
        sendRequest(
          JSONObject()
            .put("@type", "deleteChat")
            .put("chat_id", chatId),
          15_000L
        )
        if (cachedStorageChannelId == channelId) {
          cachedStorageChannelId = null
          cachedStorageChannelTitle = null
        }
        true
      }
    }

    AsyncFunction("listBackupMessages") { channelId: String ->
      val chatId = channelId.toLongOrNull() ?: throw IllegalArgumentException("Invalid channel ID")
      requireTdlibReady()
      requireAuthorized()
      runBlocking(Dispatchers.IO) {
        val result = sendRequest(
          JSONObject()
            .put("@type", "searchChatMessages")
            .put("chat_id", chatId)
            .put("query", "TELEDRIVE_BACKUP")
            .put("from_message_id", 0L)
            .put("offset", 0)
            .put("limit", 100)
            .put("filter", JSONObject().put("@type", "searchMessagesFilterDocument")),
          20_000L
        )
        val messages = result.optJSONArray("messages") ?: JSONArray()
        val out = mutableListOf<Map<String, Any?>>()
        for (i in 0 until messages.length()) {
          val msg = messages.optJSONObject(i) ?: continue
          val content = msg.optJSONObject("content") ?: continue
          if (content.optString("@type") != "messageDocument") continue
          val doc = content.optJSONObject("document") ?: continue
          val fileName = doc.optString("file_name", "")
          val caption = content.optJSONObject("caption")?.optString("text", "").orEmpty()
          if (!fileName.endsWith(".tdbackup", ignoreCase = true) && !caption.contains("TELEDRIVE_BACKUP")) {
            continue
          }
          val file = doc.optJSONObject("document") ?: continue
          val remoteId = file.optJSONObject("remote")?.optString("id", "").orEmpty()
          val resolvedFileId = remoteId.ifBlank { file.optInt("id", 0).toString() }
          out.add(
            mapOf(
              "messageId" to msg.getLong("id").toDouble(),
              "fileId" to resolvedFileId,
              "fileName" to fileName.ifBlank { "backup.tdbackup" },
              "sizeBytes" to file.optLong("expected_size", file.optLong("size", 0L)).toDouble(),
              "createdAt" to (msg.optLong("date", 0L) * 1000L).toDouble(),
              "caption" to caption
            )
          )
        }
        out
      }
    }

    AsyncFunction("verifyMessageFiles") { channelId: String, messageIds: List<Double> ->
      val chatId = channelId.toLongOrNull() ?: throw IllegalArgumentException("Invalid channel ID")
      if (messageIds.isEmpty()) return@AsyncFunction emptyList<Double>()
      requireTdlibReady()
      requireAuthorized()
      runBlocking(Dispatchers.IO) {
        val validIds = mutableListOf<Double>()
        val chunked = messageIds.map { it.toLong() }.chunked(50)
        for (chunk in chunked) {
          val arr = JSONArray()
          for (mid in chunk) arr.put(mid)
          val res = sendRequest(
            JSONObject()
              .put("@type", "getMessages")
              .put("chat_id", chatId)
              .put("message_ids", arr),
            20_000L
          )
          val messages = res.optJSONArray("messages") ?: continue
          for (i in 0 until messages.length()) {
            val msg = messages.optJSONObject(i) ?: continue
            val content = msg.optJSONObject("content") ?: continue
            if (content.optString("@type") == "messageDocument" && extractDocumentFile(msg) != null) {
              validIds.add(msg.getLong("id").toDouble())
            }
          }
        }
        validIds
      }
    }

    AsyncFunction("deleteChannelMessage") { channelId: String, messageId: Double ->
      val chatId = channelId.toLongOrNull() ?: throw IllegalArgumentException("Invalid channel ID")
      requireTdlibReady()
      requireAuthorized()
      runBlocking(Dispatchers.IO) {
        sendRequest(
          JSONObject()
            .put("@type", "deleteMessages")
            .put("chat_id", chatId)
            .put("message_ids", JSONArray().put(messageId.toLong()))
            .put("revoke", true),
          15_000L
        )
        true
      }
    }
  }

  private fun requireTdlibReady() {
    if (!tdlibLoaded) {
      throw IllegalStateException(
        "Official TDLib native binary (libtdjsonjava.so) is not packaged in this Android build."
      )
    }
  }

  private fun requireAuthorized() {
    if (currentAuthState != "authorizationStateReady") {
      throw IllegalStateException("Telegram account is not authenticated.")
    }
  }

  private fun buildTdProxyObject(
    proxyType: String,
    host: String,
    port: Int,
    secret: String,
  ): JSONObject {
    val typeObj = when (proxyType.uppercase(Locale.US)) {
      "MTPROTO" -> JSONObject()
        .put("@type", "proxyTypeMtproto")
        .put("secret", secret)
      "HTTP" -> JSONObject()
        .put("@type", "proxyTypeHttp")
        .put("username", "")
        .put("password", secret)
        .put("http_only", false)
      else -> JSONObject()
        .put("@type", "proxyTypeSocks5")
        .put("username", "")
        .put("password", secret)
    }
    return JSONObject()
      .put("@type", "proxy")
      .put("server", host)
      .put("port", port)
      .put("type", typeObj)
  }

  private fun sessionRootDir(): File {
    val ctx = appContext.reactContext
      ?: throw IllegalStateException("Android application context is unavailable")
    return File(ctx.filesDir, "tdlib_session").apply { mkdirs() }
  }

  private fun tryAutoRestoreSession() {
    val root = try {
      sessionRootDir()
    } catch (_: Throwable) {
      return
    }
    val credsFile = File(root, ".session_creds.wrap")
    val dbDir = File(root, "db")
    if (!credsFile.exists() || !dbDir.exists()) return
    val creds = readWrappedCredentials(credsFile) ?: return
    try {
      initializeSessionInternal(creds.first, creds.second, persistCreds = false)
    } catch (_: Throwable) {
    }
  }

  private fun initializeSessionInternal(
    apiId: Int,
    apiHash: String,
    persistCreds: Boolean,
  ): Map<String, Any> {
    synchronized(authInitLock) {
      val rootDir = sessionRootDir()
      val dbDir = File(rootDir, "db").apply { mkdirs() }
      val filesDir = File(rootDir, "files").apply { mkdirs() }

      if (persistCreds) {
        writeWrappedCredentials(File(rootDir, ".session_creds.wrap"), apiId, apiHash)
      }

      ensureClientActive()

      if (currentAuthState == "authorizationStateReady" ||
        currentAuthState == "authorizationStateWaitPhoneNumber" ||
        currentAuthState == "authorizationStateWaitCode" ||
        currentAuthState == "authorizationStateWaitPassword"
      ) {
        return mapOf("initialized" to true, "dbPath" to dbDir.absolutePath)
      }

      // Trigger TDLib initialization update pipeline
      try {
        val stateObj = sendRequest(JSONObject().put("@type", "getAuthorizationState"), 10_000L)
        val stateType = stateObj.optString("@type", "")
        if (stateType.isNotEmpty()) {
          updateAuthState(stateType)
        }
      } catch (_: Throwable) {
      }

      if (currentAuthState == "authorizationStateWaitTdlibParameters") {
        val dbKey = getOrCreateTdlibDbKey(rootDir)
        val params = JSONObject()
          .put("@type", "setTdlibParameters")
          .put("use_test_dc", false)
          .put("database_directory", dbDir.absolutePath)
          .put("files_directory", filesDir.absolutePath)
          .put("database_encryption_key", Base64.encodeToString(dbKey, Base64.NO_WRAP))
          .put("use_file_database", true)
          .put("use_chat_info_database", true)
          .put("use_message_database", true)
          .put("use_secret_chats", false)
          .put("api_id", apiId)
          .put("api_hash", apiHash)
          .put("system_language_code", Locale.getDefault().language.ifBlank { "en" })
          .put("device_model", "${Build.MANUFACTURER} ${Build.MODEL}".trim().ifBlank { "Android" })
          .put("system_version", "Android ${Build.VERSION.RELEASE}")
          .put("application_version", "1.0.0")

        sendRequest(params, 20_000L)

        if (currentAuthState == "authorizationStateWaitTdlibParameters") {
          waitForAuthState(15_000L) {
            it != "authorizationStateWaitTdlibParameters"
          }
        }
      }

      return mapOf("initialized" to true, "dbPath" to dbDir.absolutePath)
    }
  }

  private fun ensureClientActive() {
    synchronized(clientInitLock) {
      if (receiverStarted.compareAndSet(false, true)) {
        try {
          JsonClient.execute(
            JSONObject()
              .put("@type", "setLogVerbosityLevel")
              .put("new_verbosity_level", 1)
              .toString()
          )
        } catch (_: Throwable) {
        }
        val thread = Thread({
          while (true) {
            try {
              val raw = JsonClient.receive(1.0) ?: continue
              handleIncomingJson(raw)
            } catch (_: Throwable) {
              // Keep dispatcher alive across malformed/transient events
            }
          }
        }, "TeleDrive-TDLib-Receiver")
        thread.isDaemon = true
        thread.start()
      }

      if (clientId == 0 || currentAuthState == "authorizationStateClosed") {
        currentAuthState = "authorizationStateWaitTdlibParameters"
        clientId = JsonClient.createClientId()
      }
    }
  }

  private fun handleIncomingJson(raw: String) {
    val obj = JSONObject(raw)
    val extra = if (obj.has("@extra")) obj.optLong("@extra", 0L) else 0L
    if (extra != 0L) {
      val future = pendingRequests.remove(extra)
      if (future != null) {
        if (obj.optString("@type") == "error") {
          val msg = obj.optString("message", "Telegram request failed")
          future.completeExceptionally(IllegalStateException(msg))
        } else {
          future.complete(obj)
        }
        return
      }
    }

    when (obj.optString("@type")) {
      "updateAuthorizationState" -> {
        val stateName = obj.optJSONObject("authorization_state")?.optString("@type", "") ?: ""
        if (stateName.isNotEmpty()) {
          updateAuthState(stateName)
        }
      }

      "updateConnectionState" -> {
        val connName = obj.optJSONObject("state")?.optString("@type", "") ?: ""
        if (connName.isNotEmpty()) {
          currentTdConnectionState = connName
        }
      }

      "updateMessageSendSucceeded" -> {
        val oldId = obj.optLong("old_message_id", 0L)
        val msg = obj.optJSONObject("message")
        if (oldId != 0L && msg != null) {
          pendingMessageSends.remove(oldId)?.complete(msg)
        }
      }

      "updateMessageSendFailed" -> {
        val oldId = obj.optLong("old_message_id", 0L)
        val errorMsg = obj.optJSONObject("error")?.optString("message", "Upload failed") ?: "Upload failed"
        if (oldId != 0L) {
          pendingMessageSends.remove(oldId)?.completeExceptionally(IllegalStateException(errorMsg))
        }
      }

      "updateFile" -> {
        val fileObj = obj.optJSONObject("file") ?: return
        val tdFileId = fileObj.optInt("id", 0)
        if (tdFileId <= 0) return
        val isUpload = trackedUploadFileIds.contains(tdFileId)
        val isDownload = trackedDownloadFileIds.contains(tdFileId)
        if (!isUpload && !isDownload) return

        val totalBytes = fileObj.optLong("expected_size", fileObj.optLong("size", 0L))
        val transferredBytes = if (isUpload) {
          fileObj.optJSONObject("remote")?.optLong("uploaded_size", 0L) ?: 0L
        } else {
          fileObj.optJSONObject("local")?.optLong("downloaded_size", 0L) ?: 0L
        }
        val operationKey = if (isUpload) {
          uploadFileKeyByTdId[tdFileId]
        } else {
          downloadKeyByTdId[tdFileId]
        }
        try {
          moduleInstance?.sendEvent(
            "onTransferProgress",
            mapOf(
              "fileId" to tdFileId.toString(),
              "operationKey" to operationKey,
              "direction" to if (isUpload) "upload" else "download",
              "transferredBytes" to transferredBytes.toDouble(),
              "totalBytes" to totalBytes.toDouble()
            )
          )
        } catch (_: Throwable) {
        }
      }
    }
  }

  private fun updateAuthState(stateName: String) {
    currentAuthState = stateName
    for (waiter in authWaiters) {
      if (waiter.predicate(stateName)) {
        authWaiters.remove(waiter)
        waiter.future.complete(stateName)
      }
    }
    try {
      moduleInstance?.sendEvent("onAuthStateChanged", mapOf("state" to stateName))
    } catch (_: Throwable) {
    }
  }

  private fun waitForAuthState(timeoutMs: Long, predicate: (String) -> Boolean): String {
    if (predicate(currentAuthState)) return currentAuthState
    val future = CompletableFuture<String>()
    val waiter = AuthWaiter(predicate, future)
    authWaiters.add(waiter)
    // Re-check after adding waiter to prevent race
    val current = currentAuthState
    if (predicate(current)) {
      authWaiters.remove(waiter)
      return current
    }
    return try {
      future.get(timeoutMs, TimeUnit.MILLISECONDS)
    } finally {
      authWaiters.remove(waiter)
    }
  }

  private fun sendRequest(request: JSONObject, timeoutMs: Long): JSONObject {
    ensureClientActive()
    val id = requestSeq.getAndIncrement()
    request.put("@extra", id)
    val future = CompletableFuture<JSONObject>()
    pendingRequests[id] = future
    JsonClient.send(clientId, request.toString())
    return try {
      future.get(timeoutMs, TimeUnit.MILLISECONDS)
    } catch (e: java.util.concurrent.ExecutionException) {
      throw (e.cause ?: e)
    } finally {
      pendingRequests.remove(id)
    }
  }

  private fun inspectChannelIfMatching(
    chatId: Long,
    expectedTitle: String?,
  ): Map<String, Any?>? {
    val chat = try {
      sendRequest(JSONObject().put("@type", "getChat").put("chat_id", chatId), 10_000L)
    } catch (_: Throwable) {
      return null
    }

    val title = chat.optString("title", "")
    if (expectedTitle != null && title != expectedTitle) {
      return null
    }

    val chatType = chat.optJSONObject("type") ?: return null
    if (chatType.optString("@type") != "chatTypeSupergroup" || !chatType.optBoolean("is_channel", false)) {
      return null
    }

    val supergroupId = chatType.optLong("supergroup_id", 0L)
    if (supergroupId == 0L) return null

    val supergroup = try {
      sendRequest(
        JSONObject().put("@type", "getSupergroup").put("supergroup_id", supergroupId),
        10_000L
      )
    } catch (_: Throwable) {
      return null
    }

    val usernames = supergroup.optJSONObject("usernames")
    val activeUsernames: JSONArray? = usernames?.optJSONArray("active_usernames")
    val editableUsername = usernames?.optString("editable_username", "")?.trim().orEmpty()
    val hasPublicUsername = (activeUsernames != null && activeUsernames.length() > 0) ||
      editableUsername.isNotEmpty()

    val statusType = supergroup.optJSONObject("status")?.optString("@type", "") ?: ""
    val accessible = statusType != "chatMemberStatusLeft" && statusType != "chatMemberStatusBanned"

    val photoUri = resolveSmallPhotoUri(chat.optJSONObject("photo")?.optJSONObject("small"))

    if (accessible && !hasPublicUsername) {
      cachedStorageChannelId = chatId.toString()
      cachedStorageChannelTitle = title
    }

    return mapOf(
      "channelId" to chatId.toString(),
      "title" to title,
      "isPrivate" to !hasPublicUsername,
      "hasPublicUsername" to hasPublicUsername,
      "accessible" to accessible,
      "photoUri" to photoUri
    )
  }

  private fun resolveSmallPhotoUri(smallFile: JSONObject?): String? {
    if (smallFile == null) return null
    val local = smallFile.optJSONObject("local")
    val existingPath = local?.optString("path", "")?.trim().orEmpty()
    if (local?.optBoolean("is_downloading_completed", false) == true &&
      existingPath.isNotEmpty() &&
      File(existingPath).exists()
    ) {
      return "file://$existingPath"
    }
    val tdFileId = smallFile.optInt("id", 0)
    if (tdFileId <= 0) return null
    return try {
      val downloaded = sendRequest(
        JSONObject()
          .put("@type", "downloadFile")
          .put("file_id", tdFileId)
          .put("priority", 16)
          .put("offset", 0)
          .put("limit", 0)
          .put("synchronous", true),
        10_000L
      )
      val path = downloaded.optJSONObject("local")?.optString("path", "")?.trim().orEmpty()
      if (path.isNotEmpty() && File(path).exists()) "file://$path" else null
    } catch (_: Throwable) {
      null
    }
  }

  private fun buildConnectionStateMap(attemptAutoRestore: Boolean): Map<String, Any?> {
    if (!tdlibLoaded) {
      return mapOf(
        "connected" to false,
        "connectionStatus" to "disconnected",
        "displayName" to null,
        "firstName" to null,
        "lastName" to null,
        "username" to null,
        "phoneNumber" to null,
        "profilePhotoUri" to null,
        "userId" to null,
        "storageChannelId" to null,
        "storageChannelTitle" to null,
        "lastConnectedAt" to null,
        "sessionAvailable" to false
      )
    }

    val hasSessionCreds = try {
      File(sessionRootDir(), ".session_creds.wrap").exists()
    } catch (_: Throwable) {
      false
    }
    val hasSessionDb = try {
      File(sessionRootDir(), "db").exists()
    } catch (_: Throwable) {
      false
    }

    if (attemptAutoRestore && currentAuthState != "authorizationStateReady") {
      tryAutoRestoreSession()
    }

    if (currentAuthState != "authorizationStateReady") {
      val status = when {
        hasSessionDb && !hasSessionCreds -> "session_expired"
        hasSessionDb && (
          currentAuthState == "authorizationStateWaitPhoneNumber" ||
            currentAuthState == "authorizationStateWaitCode" ||
            currentAuthState == "authorizationStateWaitPassword"
          ) -> "session_expired"
        else -> "disconnected"
      }
      return mapOf(
        "connected" to false,
        "connectionStatus" to status,
        "displayName" to null,
        "firstName" to null,
        "lastName" to null,
        "username" to null,
        "phoneNumber" to null,
        "profilePhotoUri" to null,
        "userId" to null,
        "storageChannelId" to cachedStorageChannelId,
        "storageChannelTitle" to cachedStorageChannelTitle,
        "lastConnectedAt" to lastConnectedAtMs?.toDouble(),
        "sessionAvailable" to hasSessionCreds
      )
    }

    return try {
      val me = sendRequest(JSONObject().put("@type", "getMe"), 15_000L)
      val firstName = me.optString("first_name", "").trim()
      val lastName = me.optString("last_name", "").trim()
      val fullName = listOf(firstName, lastName).filter { it.isNotEmpty() }.joinToString(" ")
      val usernames = me.optJSONObject("usernames")
      val activeFirst = usernames?.optJSONArray("active_usernames")
        ?.let { arr -> if (arr.length() > 0) arr.optString(0, "").trim() else "" }
        .orEmpty()
      val editableUsername = usernames?.optString("editable_username", "")?.trim().orEmpty()
      val resolvedUsername = activeFirst.ifEmpty { editableUsername }.ifEmpty { null }
      val displayName = fullName.ifEmpty {
        resolvedUsername?.let { "@$it" } ?: "Telegram"
      }
      val phoneRaw = me.optString("phone_number", "").trim()
      val phoneNumber = if (phoneRaw.isNotEmpty()) {
        if (phoneRaw.startsWith("+")) phoneRaw else "+$phoneRaw"
      } else {
        null
      }
      val userId = me.optLong("id", 0L).let { if (it != 0L) it.toString() else null }
      val photoUri = resolveSmallPhotoUri(me.optJSONObject("profile_photo")?.optJSONObject("small"))

      val status = when (currentTdConnectionState) {
        "connectionStateWaitingForNetwork",
        "connectionStateConnecting",
        "connectionStateConnectingToProxy",
        "connectionStateUpdating" -> "reconnecting"
        else -> "connected"
      }
      if (status == "connected") {
        lastConnectedAtMs = System.currentTimeMillis()
      }

      mapOf(
        "connected" to true,
        "connectionStatus" to status,
        "displayName" to displayName,
        "firstName" to firstName.ifEmpty { null },
        "lastName" to lastName.ifEmpty { null },
        "username" to resolvedUsername,
        "phoneNumber" to phoneNumber,
        "profilePhotoUri" to photoUri,
        "userId" to userId,
        "storageChannelId" to cachedStorageChannelId,
        "storageChannelTitle" to cachedStorageChannelTitle,
        "lastConnectedAt" to lastConnectedAtMs?.toDouble(),
        "sessionAvailable" to true
      )
    } catch (_: Throwable) {
      mapOf(
        "connected" to false,
        "connectionStatus" to "connection_error",
        "displayName" to null,
        "firstName" to null,
        "lastName" to null,
        "username" to null,
        "phoneNumber" to null,
        "profilePhotoUri" to null,
        "userId" to null,
        "storageChannelId" to cachedStorageChannelId,
        "storageChannelTitle" to cachedStorageChannelTitle,
        "lastConnectedAt" to lastConnectedAtMs?.toDouble(),
        "sessionAvailable" to hasSessionCreds
      )
    }
  }

  private fun extractDocumentFile(message: JSONObject): JSONObject? {
    val content = message.optJSONObject("content") ?: return null
    if (content.optString("@type") != "messageDocument") return null
    val doc = content.optJSONObject("document") ?: return null
    return doc.optJSONObject("document")
  }

  private fun getOrCreateWrapKey(): SecretKey {
    val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
    val existing = keyStore.getKey(TDLIB_WRAP_KEY_ALIAS, null) as? SecretKey
    if (existing != null) return existing
    val keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
    keyGen.init(
      KeyGenParameterSpec.Builder(
        TDLIB_WRAP_KEY_ALIAS,
        KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
      )
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .setRandomizedEncryptionRequired(true)
        .build()
    )
    return keyGen.generateKey()
  }

  private fun sealWithKeystore(plaintext: ByteArray): ByteArray {
    val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION).apply {
      init(Cipher.ENCRYPT_MODE, getOrCreateWrapKey())
    }
    val iv = cipher.iv
    val ciphertext = cipher.doFinal(plaintext)
    return ByteArray(iv.size + ciphertext.size).apply {
      System.arraycopy(iv, 0, this, 0, iv.size)
      System.arraycopy(ciphertext, 0, this, iv.size, ciphertext.size)
    }
  }

  private fun unsealWithKeystore(blob: ByteArray): ByteArray? {
    if (blob.size <= GCM_IV_LENGTH_BYTES) return null
    return try {
      val iv = blob.copyOfRange(0, GCM_IV_LENGTH_BYTES)
      val ciphertext = blob.copyOfRange(GCM_IV_LENGTH_BYTES, blob.size)
      val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION).apply {
        init(Cipher.DECRYPT_MODE, getOrCreateWrapKey(), GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
      }
      cipher.doFinal(ciphertext)
    } catch (_: Throwable) {
      null
    }
  }

  private fun getOrCreateTdlibDbKey(rootDir: File): ByteArray {
    val keyFile = File(rootDir, ".db_key.wrap")
    if (keyFile.exists()) {
      unsealWithKeystore(keyFile.readBytes())?.let {
        if (it.size == 32) return it
      }
    }
    val rawKey = ByteArray(32).also { SecureRandom().nextBytes(it) }
    keyFile.writeBytes(sealWithKeystore(rawKey))
    return rawKey
  }

  private fun writeWrappedCredentials(file: File, apiId: Int, apiHash: String) {
    val payload = JSONObject()
      .put("apiId", apiId)
      .put("apiHash", apiHash)
      .toString()
      .toByteArray(Charsets.UTF_8)
    file.writeBytes(sealWithKeystore(payload))
  }

  private fun readWrappedCredentials(file: File): Pair<Int, String>? {
    if (!file.exists()) return null
    val raw = unsealWithKeystore(file.readBytes()) ?: return null
    return try {
      val obj = JSONObject(String(raw, Charsets.UTF_8))
      val id = obj.optInt("apiId", 0)
      val hash = obj.optString("apiHash", "").trim()
      if (id > 0 && hash.isNotEmpty()) id to hash else null
    } catch (_: Throwable) {
      null
    }
  }

  private fun clearPersistedSessionMetadata() {
    try {
      val root = sessionRootDir()
      File(root, ".session_creds.wrap").delete()
    } catch (_: Throwable) {
    }
  }
}
