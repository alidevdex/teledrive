package expo.modules.teledrivecrypto

import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.content.pm.Signature
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.security.MessageDigest

/**
 * Native Android package inspection & official system installer handoff for TeleDrive updates.
 * Never performs silent background installation; checks REQUEST_INSTALL_PACKAGES
 * and delegates verified APK artifacts to Android's package installer via FileProvider.
 */
class TeleDriveUpdaterModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TeleDriveUpdater")

    AsyncFunction("getInstalledBuildInfo") {
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context unavailable")
      val pkgInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        context.packageManager.getPackageInfo(
          context.packageName,
          PackageManager.PackageInfoFlags.of(0)
        )
      } else {
        @Suppress("DEPRECATION")
        context.packageManager.getPackageInfo(context.packageName, 0)
      }
      val buildNumber = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        pkgInfo.longVersionCode.toInt()
      } else {
        @Suppress("DEPRECATION")
        pkgInfo.versionCode
      }
      mapOf(
        "packageName" to context.packageName,
        "versionName" to (pkgInfo.versionName ?: "1.0.0"),
        "versionCode" to buildNumber,
        "sdkInt" to Build.VERSION.SDK_INT,
        "supportedAbis" to Build.SUPPORTED_ABIS.toList()
      )
    }

    AsyncFunction("canRequestPackageInstalls") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.packageManager.canRequestPackageInstalls()
      } else {
        true
      }
    }

    AsyncFunction("openInstallPermissionSettings") {
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context unavailable")
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val intent = Intent(
          Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
          Uri.parse("package:${context.packageName}")
        ).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
      }
      true
    }

    AsyncFunction("verifyApkSignature") { filePath: String ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context unavailable")
      verifySignatureMatch(context.packageManager, context.packageName, filePath)
    }

    AsyncFunction("launchApkInstaller") { fileOrContentUri: String ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context unavailable")

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
        !context.packageManager.canRequestPackageInstalls()
      ) {
        throw SecurityException("REQUEST_INSTALL_PACKAGES permission is not granted")
      }

      val cleaned = fileOrContentUri.trim()
      require(cleaned.isNotEmpty()) { "Update package URI is empty" }

      val contentUri: Uri = if (cleaned.startsWith("content://")) {
        Uri.parse(cleaned)
      } else {
        val file = File(cleaned.removePrefix("file://"))
        require(file.exists() && file.isFile) { "Verified APK file does not exist" }
        val sigCheck = verifySignatureMatch(context.packageManager, context.packageName, file.absolutePath)
        if (sigCheck["compatible"] != true) {
          throw SecurityException(
            (sigCheck["reason"] as? String)
              ?: "APK signing certificate is incompatible with installed application."
          )
        }
        FileProvider.getUriForFile(
          context,
          "${context.packageName}.FileSystemFileProvider",
          file
        )
      }

      val installIntent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(contentUri, "application/vnd.android.package-archive")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      context.startActivity(installIntent)
      true
    }
  }

  private fun extractCertDigests(pkgInfo: PackageInfo?): Set<String> {
    if (pkgInfo == null) return emptySet()
    val sigs: Array<Signature>? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      val signingInfo = pkgInfo.signingInfo
      if (signingInfo == null) {
        null
      } else if (signingInfo.hasMultipleSigners()) {
        signingInfo.apkContentsSigners
      } else {
        signingInfo.signingCertificateHistory
      }
    } else {
      @Suppress("DEPRECATION")
      pkgInfo.signatures
    }
    if (sigs.isNullOrEmpty()) return emptySet()
    val md = MessageDigest.getInstance("SHA-256")
    return sigs.map { sig ->
      md.reset()
      md.digest(sig.toByteArray()).joinToString("") { "%02x".format(it) }
    }.toSet()
  }

  private fun verifySignatureMatch(
    pm: PackageManager,
    packageName: String,
    apkUriOrPath: String,
  ): Map<String, Any?> {
    val file = File(apkUriOrPath.removePrefix("file://").trim())
    if (!file.exists() || !file.isFile) {
      return mapOf("compatible" to false, "reason" to "APK file does not exist.")
    }

    val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      PackageManager.GET_SIGNING_CERTIFICATES
    } else {
      @Suppress("DEPRECATION")
      PackageManager.GET_SIGNATURES
    }

    val installedInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      pm.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(flags.toLong()))
    } else {
      @Suppress("DEPRECATION")
      pm.getPackageInfo(packageName, flags)
    }

    val archiveInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      pm.getPackageArchiveInfo(file.absolutePath, PackageManager.PackageInfoFlags.of(flags.toLong()))
    } else {
      @Suppress("DEPRECATION")
      pm.getPackageArchiveInfo(file.absolutePath, flags)
    } ?: return mapOf("compatible" to false, "reason" to "Unable to parse APK package archive.")

    if (archiveInfo.packageName != packageName) {
      return mapOf(
        "compatible" to false,
        "reason" to "APK package identifier (${archiveInfo.packageName}) does not match $packageName."
      )
    }

    val installedDigests = extractCertDigests(installedInfo)
    val archiveDigests = extractCertDigests(archiveInfo)
    if (installedDigests.isEmpty() || archiveDigests.isEmpty()) {
      return mapOf("compatible" to false, "reason" to "Missing APK signing certificate.")
    }

    val matches = installedDigests.any { it in archiveDigests }
    return if (matches) {
      mapOf("compatible" to true, "reason" to null)
    } else {
      mapOf(
        "compatible" to false,
        "reason" to "Update signing certificate does not match the installed TeleDrive application."
      )
    }
  }
}
