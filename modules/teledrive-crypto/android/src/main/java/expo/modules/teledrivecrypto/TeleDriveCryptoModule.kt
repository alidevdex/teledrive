package expo.modules.teledrivecrypto

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.spec.MGF1ParameterSpec
import java.security.spec.PKCS8EncodedKeySpec
import java.security.spec.X509EncodedKeySpec
import java.util.Arrays
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.CipherInputStream
import javax.crypto.CipherOutputStream
import javax.crypto.KeyGenerator
import javax.crypto.Mac
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.OAEPParameterSpec
import javax.crypto.spec.PSource
import javax.crypto.spec.SecretKeySpec
import org.json.JSONObject

class TeleDriveCryptoModule : Module() {
  companion object {
    private const val ANDROID_KEYSTORE = "AndroidKeyStore"
    private const val MASTER_KEY_ALIAS = "teledrive_master_aes_key_v1"
    private const val VAULT_KEY_ALIAS = "teledrive_vault_key_v1"
    private const val VAULT_KEY_FILENAME = "teledrive_vault_key_v1.bin"
    private const val AES_GCM_TRANSFORMATION = "AES/GCM/NoPadding"
    private const val GCM_IV_LENGTH_BYTES = 12
    private const val GCM_TAG_LENGTH_BITS = 128
    private const val BUFFER_SIZE = 64 * 1024
    private const val BACKUP_MAGIC = "TELEDRIVE_BACKUP"
    private const val BACKUP_FORMAT_VERSION = 1
    private const val BACKUP_KDF = "PBKDF2-HMAC-SHA256"
    private const val BACKUP_KDF_ITERATIONS = 120_000
    private const val MAX_BACKUP_INSPECT_BYTES = 64L * 1024L * 1024L
    private const val RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
  }

  override fun definition() = ModuleDefinition {
    Name("TeleDriveCrypto")

    AsyncFunction("computeSha256") { filePath: String ->
      val file = resolveSafeFile(filePath)
      require(file.exists() && file.isFile) { "Source file does not exist" }
      val digest = MessageDigest.getInstance("SHA-256")
      FileInputStream(file).use { input ->
        val buffer = ByteArray(BUFFER_SIZE)
        var read = input.read(buffer)
        while (read != -1) {
          digest.update(buffer, 0, read)
          read = input.read(buffer)
        }
      }
      digest.digest().joinToString("") { "%02x".format(it) }
    }

    AsyncFunction("encryptFile") { inputPath: String, outputPath: String ->
      val inputFile = resolveSafeFile(inputPath)
      val outputFile = resolveSafeFile(outputPath)
      require(inputFile.exists() && inputFile.isFile) { "Plaintext file missing" }

      val secretKey = getOrCreateVaultKey()
      val iv = ByteArray(GCM_IV_LENGTH_BYTES).also { SecureRandom().nextBytes(it) }
      val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION).apply {
        init(Cipher.ENCRYPT_MODE, secretKey, GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
      }

      val tempOut = File(outputFile.parentFile, "${outputFile.name}.tmp")
      try {
        outputFile.parentFile?.mkdirs()
        FileInputStream(inputFile).use { input ->
          FileOutputStream(tempOut).use { fos ->
            CipherOutputStream(fos, cipher).use { cos ->
              val buffer = ByteArray(BUFFER_SIZE)
              var read = input.read(buffer)
              while (read != -1) {
                cos.write(buffer, 0, read)
                read = input.read(buffer)
              }
            }
          }
        }
        if (outputFile.exists()) outputFile.delete()
        check(tempOut.renameTo(outputFile)) { "Failed to commit encrypted artifact" }
      } catch (t: Throwable) {
        tempOut.delete()
        throw t
      }

      mapOf(
        "algorithm" to "AES-256-GCM",
        "ivBase64" to Base64.encodeToString(iv, Base64.NO_WRAP),
        "keyAlias" to VAULT_KEY_ALIAS,
        "encryptedBytes" to outputFile.length()
      )
    }

    AsyncFunction("decryptFile") { inputPath: String, outputPath: String, ivBase64: String ->
      val inputFile = resolveSafeFile(inputPath)
      val outputFile = resolveSafeFile(outputPath)
      require(inputFile.exists() && inputFile.isFile) { "Encrypted file missing" }

      val iv = Base64.decode(ivBase64, Base64.NO_WRAP)
      require(iv.size == GCM_IV_LENGTH_BYTES) { "Invalid AES-GCM IV length" }

      // Try portable Vault Key first, then fall back to legacy AndroidKeyStore master key
      val candidateKeys = buildList<SecretKey> {
        getExistingVaultKey()?.let { add(it) }
        getExistingMasterKey()?.let { add(it) }
      }
      if (candidateKeys.isEmpty()) {
        throw IllegalStateException("Encryption key missing from Android Keystore")
      }

      var lastError: Throwable? = null
      for (candidate in candidateKeys) {
        val tempOut = File(outputFile.parentFile, "${outputFile.name}.tmp")
        try {
          val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION).apply {
            init(Cipher.DECRYPT_MODE, candidate, GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
          }
          outputFile.parentFile?.mkdirs()
          FileInputStream(inputFile).use { fis ->
            CipherInputStream(fis, cipher).use { cis ->
              FileOutputStream(tempOut).use { fos ->
                val buffer = ByteArray(BUFFER_SIZE)
                var read = cis.read(buffer)
                while (read != -1) {
                  fos.write(buffer, 0, read)
                  read = cis.read(buffer)
                }
              }
            }
          }
          if (outputFile.exists()) outputFile.delete()
          check(tempOut.renameTo(outputFile)) { "Failed to commit authenticated plaintext" }
          return@AsyncFunction outputFile.absolutePath
        } catch (t: Throwable) {
          tempOut.delete()
          lastError = t
        }
      }
      throw (lastError ?: IllegalStateException("Decryption or authentication tag verification failed."))
    }

    AsyncFunction("exportVaultKeyBase64") {
      val key = getOrCreateVaultKey()
      val encoded = key.encoded
        ?: throw IllegalStateException("Vault key bytes unavailable for export")
      try {
        Base64.encodeToString(encoded, Base64.NO_WRAP)
      } finally {
        Arrays.fill(encoded, 0)
      }
    }

    AsyncFunction("importVaultKeyBase64") { keyBase64: String ->
      val raw = Base64.decode(keyBase64.trim(), Base64.NO_WRAP)
      require(raw.size == 32) { "Invalid AES-256 Vault Key length" }
      try {
        saveVaultKeyBytes(raw)
        true
      } finally {
        Arrays.fill(raw, 0)
      }
    }

    AsyncFunction("generateRecoveryKey") {
      generateRecoveryKeyString()
    }

    AsyncFunction("createBackupSecurityBundle") { password: String, recoveryKey: String ->
      val normalizedPw = password.toByteArray(Charsets.UTF_8)
      val normalizedRk = normalizeRecoveryKey(recoveryKey).toByteArray(Charsets.UTF_8)
      require(password.length >= 6) { "Backup password must be at least 6 characters." }
      require(normalizedRk.size >= 16) { "Valid Recovery Key required." }

      val keyPairGen = KeyPairGenerator.getInstance("RSA").apply { initialize(2048, SecureRandom()) }
      val pair = keyPairGen.generateKeyPair()
      val pubB64 = Base64.encodeToString(pair.public.encoded, Base64.NO_WRAP)
      val privBytes = pair.private.encoded
      val bundleDek = ByteArray(32)
      SecureRandom().nextBytes(bundleDek)

      try {
        val (privIv, wrappedPrivCipher) = aesGcmEncrypt(bundleDek, privBytes)
        val pwWrap = wrapKeyWithSecret(bundleDek, normalizedPw, BACKUP_KDF_ITERATIONS)
        val rkWrap = wrapKeyWithSecret(bundleDek, normalizedRk, BACKUP_KDF_ITERATIONS)
        val bundleJson = JSONObject()
          .put("formatVersion", BACKUP_FORMAT_VERSION)
          .put("kdf", BACKUP_KDF)
          .put("iterations", BACKUP_KDF_ITERATIONS)
          .put("wrappedByPassword", pwWrap)
          .put("wrappedByRecoveryKey", rkWrap)
          .put("privateKeyIvBase64", Base64.encodeToString(privIv, Base64.NO_WRAP))
          .put("encryptedPrivateKeyBase64", Base64.encodeToString(wrappedPrivCipher, Base64.NO_WRAP))
          .toString()

        mapOf(
          "publicKeyBase64" to pubB64,
          "wrappedPrivateKeyBundleJson" to bundleJson
        )
      } finally {
        Arrays.fill(privBytes, 0)
        Arrays.fill(bundleDek, 0)
        Arrays.fill(normalizedPw, 0)
        Arrays.fill(normalizedRk, 0)
      }
    }

    AsyncFunction("createEncryptedBackup") {
        plaintextManifestJson: String,
        password: String,
        recoveryKey: String,
        outputPath: String,
        backupId: String,
        createdAt: Double ->
      val outFile = resolveSafeFile(outputPath)
      val pwBytes = password.toByteArray(Charsets.UTF_8)
      val rkBytes = normalizeRecoveryKey(recoveryKey).toByteArray(Charsets.UTF_8)
      require(password.length >= 6) { "Backup password must be at least 6 characters." }
      require(rkBytes.size >= 16) { "Valid Recovery Key required." }

      val dek = ByteArray(32)
      SecureRandom().nextBytes(dek)
      val createdLong = createdAt.toLong()
      try {
        val (payloadIv, cipherBytes) = aesGcmEncrypt(dek, plaintextManifestJson.toByteArray(Charsets.UTF_8))
        val pwWrap = wrapKeyWithSecret(dek, pwBytes, BACKUP_KDF_ITERATIONS)
        val rkWrap = wrapKeyWithSecret(dek, rkBytes, BACKUP_KDF_ITERATIONS)
        writeBackupEnvelope(
          outFile = outFile,
          backupId = backupId,
          createdAt = createdLong,
          payloadIv = payloadIv,
          cipherBytes = cipherBytes,
          wrappedByPassword = pwWrap,
          wrappedByRecoveryKey = rkWrap,
          wrappedAutoRsa = null
        )
      } finally {
        Arrays.fill(dek, 0)
        Arrays.fill(pwBytes, 0)
        Arrays.fill(rkBytes, 0)
      }
    }

    AsyncFunction("createAutoEncryptedBackup") {
        plaintextManifestJson: String,
        publicKeyBase64: String,
        wrappedPrivateKeyBundleJson: String,
        outputPath: String,
        backupId: String,
        createdAt: Double ->
      val outFile = resolveSafeFile(outputPath)
      val pubBytes = Base64.decode(publicKeyBase64, Base64.NO_WRAP)
      val pubKey = KeyFactory.getInstance("RSA").generatePublic(X509EncodedKeySpec(pubBytes))
      val rsaCipher = Cipher.getInstance("RSA/ECB/OAEPWithSHA-256AndMGF1Padding").apply {
        init(
          Cipher.ENCRYPT_MODE,
          pubKey,
          OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA256, PSource.PSpecified.DEFAULT)
        )
      }

      val dek = ByteArray(32)
      SecureRandom().nextBytes(dek)
      val createdLong = createdAt.toLong()
      try {
        val (payloadIv, cipherBytes) = aesGcmEncrypt(dek, plaintextManifestJson.toByteArray(Charsets.UTF_8))
        val rsaWrappedDekB64 = Base64.encodeToString(rsaCipher.doFinal(dek), Base64.NO_WRAP)
        val autoObj = JSONObject()
          .put("rsaWrappedDekBase64", rsaWrappedDekB64)
          .put("keyBundle", JSONObject(wrappedPrivateKeyBundleJson))

        writeBackupEnvelope(
          outFile = outFile,
          backupId = backupId,
          createdAt = createdLong,
          payloadIv = payloadIv,
          cipherBytes = cipherBytes,
          wrappedByPassword = null,
          wrappedByRecoveryKey = null,
          wrappedAutoRsa = autoObj
        )
      } finally {
        Arrays.fill(dek, 0)
      }
    }

    AsyncFunction("inspectEncryptedBackup") { filePath: String ->
      val file = resolveSafeFile(filePath)
      inspectBackupInternal(file)
    }

    AsyncFunction("decryptEncryptedBackup") { filePath: String, credential: String, credentialType: String ->
      val file = resolveSafeFile(filePath)
      val inspection = inspectBackupInternal(file)
      if (inspection["valid"] != true) {
        throw IllegalStateException((inspection["error"] as? String) ?: "Corrupted or invalid backup file.")
      }

      val root = JSONObject(file.readText(Charsets.UTF_8))
      val rawCred = credential.trim()
      val isRecovery = credentialType == "recovery_key"
      val credBytes = if (isRecovery) {
        normalizeRecoveryKey(rawCred).toByteArray(Charsets.UTF_8)
      } else {
        rawCred.toByteArray(Charsets.UTF_8)
      }

      val dek: ByteArray = try {
        val autoRsa = root.optJSONObject("wrappedAutoRsa")
        if (autoRsa != null) {
          val keyBundle = autoRsa.getJSONObject("keyBundle")
          val slotName = if (isRecovery) "wrappedByRecoveryKey" else "wrappedByPassword"
          val slot = keyBundle.optJSONObject(slotName)
            ?: throw IllegalStateException("This backup does not support the selected unlock method.")
          val bundleDek = unwrapKeyWithSecret(
            slot,
            credBytes,
            keyBundle.optInt("iterations", BACKUP_KDF_ITERATIONS)
          )
          val privKeyBytes = try {
            aesGcmDecrypt(
              bundleDek,
              Base64.decode(keyBundle.getString("privateKeyIvBase64"), Base64.NO_WRAP),
              Base64.decode(keyBundle.getString("encryptedPrivateKeyBase64"), Base64.NO_WRAP)
            )
          } finally {
            Arrays.fill(bundleDek, 0)
          }
          try {
            val privKey = KeyFactory.getInstance("RSA").generatePrivate(PKCS8EncodedKeySpec(privKeyBytes))
            val rsaCipher = Cipher.getInstance("RSA/ECB/OAEPWithSHA-256AndMGF1Padding").apply {
              init(
                Cipher.DECRYPT_MODE,
                privKey,
                OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA256, PSource.PSpecified.DEFAULT)
              )
            }
            rsaCipher.doFinal(Base64.decode(autoRsa.getString("rsaWrappedDekBase64"), Base64.NO_WRAP))
          } finally {
            Arrays.fill(privKeyBytes, 0)
          }
        } else {
          val slotName = if (isRecovery) "wrappedByRecoveryKey" else "wrappedByPassword"
          val slot = root.optJSONObject(slotName)
            ?: throw IllegalStateException("This backup does not support the selected unlock method.")
          unwrapKeyWithSecret(slot, credBytes, root.optInt("iterations", BACKUP_KDF_ITERATIONS))
        }
      } catch (_: AEADBadTagException) {
        throw IllegalStateException(
          if (isRecovery) "Invalid Recovery Key." else "Incorrect backup password."
        )
      } finally {
        Arrays.fill(credBytes, 0)
      }

      try {
        val iv = Base64.decode(root.getString("payloadIvBase64"), Base64.NO_WRAP)
        val cipherBytes = Base64.decode(root.getString("ciphertextBase64"), Base64.NO_WRAP)
        val plain = aesGcmDecrypt(dek, iv, cipherBytes)
        String(plain, Charsets.UTF_8)
      } catch (_: AEADBadTagException) {
        throw IllegalStateException("Backup payload failed AES-GCM authentication.")
      } finally {
        Arrays.fill(dek, 0)
      }
    }
  }

  private fun resolveSafeFile(path: String): File {
    val normalized = path.removePrefix("file://").trim()
    require(normalized.isNotEmpty()) { "File path cannot be empty" }
    return File(normalized)
  }

  private fun getExistingMasterKey(): SecretKey? {
    val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
    return keyStore.getKey(MASTER_KEY_ALIAS, null) as? SecretKey
  }

  private fun getOrCreateMasterKey(): SecretKey {
    getExistingMasterKey()?.let { return it }

    val keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
    val spec = KeyGenParameterSpec.Builder(
      MASTER_KEY_ALIAS,
      KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
    )
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setKeySize(256)
      .setRandomizedEncryptionRequired(true)
      .build()
    keyGen.init(spec)
    return keyGen.generateKey()
  }

  private fun getVaultKeyFile(): File {
    val ctx = appContext.reactContext
      ?: throw IllegalStateException("React context unavailable for Vault Key storage")
    return File(ctx.filesDir, VAULT_KEY_FILENAME)
  }

  private fun getExistingVaultKey(): SecretKey? {
    val file = try {
      getVaultKeyFile()
    } catch (_: Throwable) {
      return null
    }
    if (!file.exists() || !file.isFile) return null
    val masterKey = getExistingMasterKey() ?: return null
    val payload = file.readBytes()
    if (payload.size <= GCM_IV_LENGTH_BYTES + 16) return null
    val iv = payload.copyOfRange(0, GCM_IV_LENGTH_BYTES)
    val cipherBytes = payload.copyOfRange(GCM_IV_LENGTH_BYTES, payload.size)
    return try {
      val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION).apply {
        init(Cipher.DECRYPT_MODE, masterKey, GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
      }
      val rawKey = cipher.doFinal(cipherBytes)
      try {
        SecretKeySpec(rawKey, "AES")
      } finally {
        Arrays.fill(rawKey, 0)
      }
    } catch (_: Throwable) {
      null
    }
  }

  private fun saveVaultKeyBytes(rawKey: ByteArray) {
    require(rawKey.size == 32) { "Vault Key must be 256 bits" }
    val masterKey = getOrCreateMasterKey()
    val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION).apply {
      init(Cipher.ENCRYPT_MODE, masterKey)
    }
    val iv = cipher.iv
    check(iv != null && iv.size == GCM_IV_LENGTH_BYTES) { "Invalid Keystore IV" }
    val wrapped = cipher.doFinal(rawKey)

    val outFile = getVaultKeyFile()
    val tmp = File(outFile.parentFile, "${outFile.name}.tmp")
    FileOutputStream(tmp).use { fos ->
      fos.write(iv)
      fos.write(wrapped)
    }
    if (outFile.exists()) outFile.delete()
    check(tmp.renameTo(outFile)) { "Failed to persist wrapped Vault Key" }
  }

  private fun getOrCreateVaultKey(): SecretKey {
    getExistingVaultKey()?.let { return it }
    val rawKey = ByteArray(32).also { SecureRandom().nextBytes(it) }
    return try {
      saveVaultKeyBytes(rawKey)
      SecretKeySpec(rawKey, "AES")
    } finally {
      Arrays.fill(rawKey, 0)
    }
  }

  private fun generateRecoveryKeyString(): String {
    val rnd = SecureRandom()
    val raw = ByteArray(28)
    rnd.nextBytes(raw)
    val sb = StringBuilder("TDRK")
    for (i in 0 until 28) {
      if (i % 4 == 0) sb.append('-')
      val idx = (raw[i].toInt() and 0xFF) % RECOVERY_ALPHABET.length
      sb.append(RECOVERY_ALPHABET[idx])
    }
    return sb.toString()
  }

  private fun normalizeRecoveryKey(input: String): String {
    return input.trim().uppercase(java.util.Locale.US).replace(Regex("[\\s-]"), "")
  }

  private fun derivePbkdf2HmacSha256(
    secret: ByteArray,
    salt: ByteArray,
    iterations: Int,
    keyLenBytes: Int,
  ): ByteArray {
    val mac = Mac.getInstance("HmacSHA256")
    mac.init(SecretKeySpec(secret, "HmacSHA256"))
    val dk = ByteArray(keyLenBytes)
    val blockCount = (keyLenBytes + 31) / 32
    val intBlock = ByteArray(4)
    var offset = 0
    for (blockIndex in 1..blockCount) {
      intBlock[0] = (blockIndex ushr 24).toByte()
      intBlock[1] = (blockIndex ushr 16).toByte()
      intBlock[2] = (blockIndex ushr 8).toByte()
      intBlock[3] = blockIndex.toByte()

      mac.reset()
      mac.update(salt)
      mac.update(intBlock)
      var u = mac.doFinal()
      val t = u.copyOf()
      for (iter in 2..iterations) {
        mac.reset()
        u = mac.doFinal(u)
        for (j in t.indices) {
          t[j] = (t[j].toInt() xor u[j].toInt()).toByte()
        }
      }
      val copyLen = minOf(32, keyLenBytes - offset)
      System.arraycopy(t, 0, dk, offset, copyLen)
      offset += copyLen
    }
    return dk
  }

  private fun aesGcmEncrypt(keyBytes: ByteArray, plain: ByteArray): Pair<ByteArray, ByteArray> {
    val iv = ByteArray(GCM_IV_LENGTH_BYTES)
    SecureRandom().nextBytes(iv)
    val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION).apply {
      init(Cipher.ENCRYPT_MODE, SecretKeySpec(keyBytes, "AES"), GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
    }
    return Pair(iv, cipher.doFinal(plain))
  }

  private fun aesGcmDecrypt(keyBytes: ByteArray, iv: ByteArray, cipherBytes: ByteArray): ByteArray {
    require(iv.size == GCM_IV_LENGTH_BYTES) { "Invalid AES-GCM IV" }
    val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION).apply {
      init(Cipher.DECRYPT_MODE, SecretKeySpec(keyBytes, "AES"), GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
    }
    return cipher.doFinal(cipherBytes)
  }

  private fun wrapKeyWithSecret(dek: ByteArray, secretBytes: ByteArray, iterations: Int): JSONObject {
    val salt = ByteArray(16)
    SecureRandom().nextBytes(salt)
    val kek = derivePbkdf2HmacSha256(secretBytes, salt, iterations, 32)
    return try {
      val (iv, wrapped) = aesGcmEncrypt(kek, dek)
      JSONObject()
        .put("saltBase64", Base64.encodeToString(salt, Base64.NO_WRAP))
        .put("ivBase64", Base64.encodeToString(iv, Base64.NO_WRAP))
        .put("wrappedDekBase64", Base64.encodeToString(wrapped, Base64.NO_WRAP))
    } finally {
      Arrays.fill(kek, 0)
    }
  }

  private fun unwrapKeyWithSecret(slot: JSONObject, secretBytes: ByteArray, iterations: Int): ByteArray {
    val salt = Base64.decode(slot.getString("saltBase64"), Base64.NO_WRAP)
    val iv = Base64.decode(slot.getString("ivBase64"), Base64.NO_WRAP)
    val wrapped = Base64.decode(slot.getString("wrappedDekBase64"), Base64.NO_WRAP)
    val kek = derivePbkdf2HmacSha256(secretBytes, salt, iterations, 32)
    return try {
      aesGcmDecrypt(kek, iv, wrapped)
    } finally {
      Arrays.fill(kek, 0)
    }
  }

  private fun sha256Hex(bytes: ByteArray): String {
    return MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
  }

  private fun computeEnvelopeDigest(
    magic: String,
    version: Int,
    backupId: String,
    createdAt: Long,
    algorithm: String,
    kdf: String,
    iterations: Int,
    payloadSha256: String,
  ): String {
    val canonical = "$magic|$version|$backupId|$createdAt|$algorithm|$kdf|$iterations|$payloadSha256"
    return sha256Hex(canonical.toByteArray(Charsets.UTF_8))
  }

  private fun writeBackupEnvelope(
    outFile: File,
    backupId: String,
    createdAt: Long,
    payloadIv: ByteArray,
    cipherBytes: ByteArray,
    wrappedByPassword: JSONObject?,
    wrappedByRecoveryKey: JSONObject?,
    wrappedAutoRsa: JSONObject?,
  ): Map<String, Any> {
    val payloadIvB64 = Base64.encodeToString(payloadIv, Base64.NO_WRAP)
    val ciphertextB64 = Base64.encodeToString(cipherBytes, Base64.NO_WRAP)
    val payloadSha256 = sha256Hex("$payloadIvB64.$ciphertextB64".toByteArray(Charsets.UTF_8))
    val fileSha256 = computeEnvelopeDigest(
      BACKUP_MAGIC,
      BACKUP_FORMAT_VERSION,
      backupId,
      createdAt,
      "AES-256-GCM",
      BACKUP_KDF,
      BACKUP_KDF_ITERATIONS,
      payloadSha256
    )

    val envelope = JSONObject()
      .put("magic", BACKUP_MAGIC)
      .put("formatVersion", BACKUP_FORMAT_VERSION)
      .put("backupId", backupId)
      .put("createdAt", createdAt)
      .put("algorithm", "AES-256-GCM")
      .put("kdf", BACKUP_KDF)
      .put("iterations", BACKUP_KDF_ITERATIONS)
      .put("payloadIvBase64", payloadIvB64)
      .put("ciphertextBase64", ciphertextB64)
      .put("payloadSha256", payloadSha256)
      .put("fileSha256", fileSha256)

    if (wrappedByPassword != null) envelope.put("wrappedByPassword", wrappedByPassword)
    if (wrappedByRecoveryKey != null) envelope.put("wrappedByRecoveryKey", wrappedByRecoveryKey)
    if (wrappedAutoRsa != null) envelope.put("wrappedAutoRsa", wrappedAutoRsa)

    outFile.parentFile?.mkdirs()
    val tmp = File(outFile.parentFile, "${outFile.name}.tmp")
    tmp.writeText(envelope.toString(), Charsets.UTF_8)
    if (outFile.exists()) outFile.delete()
    check(tmp.renameTo(outFile)) { "Failed to commit encrypted backup artifact" }

    return mapOf(
      "filePath" to outFile.absolutePath,
      "sizeBytes" to outFile.length().toDouble(),
      "fileSha256" to fileSha256,
      "payloadSha256" to payloadSha256,
      "formatVersion" to BACKUP_FORMAT_VERSION,
      "algorithm" to "AES-256-GCM"
    )
  }

  private fun inspectBackupInternal(file: File): Map<String, Any?> {
    if (!file.exists() || !file.isFile) {
      return mapOf("valid" to false, "error" to "Backup file does not exist.", "unsupportedVersion" to false)
    }
    if (file.length() <= 0 || file.length() > MAX_BACKUP_INSPECT_BYTES) {
      return mapOf("valid" to false, "error" to "Backup file size is invalid or corrupted.", "unsupportedVersion" to false)
    }
    val root = try {
      JSONObject(file.readText(Charsets.UTF_8))
    } catch (_: Throwable) {
      return mapOf("valid" to false, "error" to "Invalid .tdbackup file format.", "unsupportedVersion" to false)
    }

    val magic = root.optString("magic", "")
    if (magic != BACKUP_MAGIC) {
      return mapOf("valid" to false, "error" to "Unrecognized backup file header.", "unsupportedVersion" to false)
    }

    val formatVersion = root.optInt("formatVersion", 0)
    if (formatVersion != BACKUP_FORMAT_VERSION) {
      return mapOf(
        "valid" to false,
        "formatVersion" to formatVersion,
        "unsupportedVersion" to true,
        "error" to "Unsupported backup format version ($formatVersion)."
      )
    }

    val backupId = root.optString("backupId", "")
    val createdAt = root.optLong("createdAt", 0L)
    val algorithm = root.optString("algorithm", "AES-256-GCM")
    val kdf = root.optString("kdf", BACKUP_KDF)
    val iterations = root.optInt("iterations", BACKUP_KDF_ITERATIONS)
    val payloadIv = root.optString("payloadIvBase64", "")
    val ciphertext = root.optString("ciphertextBase64", "")
    val payloadSha = root.optString("payloadSha256", "")
    val fileSha = root.optString("fileSha256", "")

    if (backupId.isBlank() || createdAt <= 0L || payloadIv.isBlank() || ciphertext.isBlank()) {
      return mapOf("valid" to false, "error" to "Corrupted backup envelope metadata.", "unsupportedVersion" to false)
    }

    val actualPayloadSha = sha256Hex("$payloadIv.$ciphertext".toByteArray(Charsets.UTF_8))
    val actualFileSha = computeEnvelopeDigest(
      magic,
      formatVersion,
      backupId,
      createdAt,
      algorithm,
      kdf,
      iterations,
      actualPayloadSha
    )
    val integrityOk = actualPayloadSha.equals(payloadSha, ignoreCase = true) &&
      actualFileSha.equals(fileSha, ignoreCase = true)

    return mapOf(
      "valid" to integrityOk,
      "integrityVerified" to integrityOk,
      "unsupportedVersion" to false,
      "formatVersion" to formatVersion,
      "backupId" to backupId,
      "createdAt" to createdAt.toDouble(),
      "algorithm" to algorithm,
      "sizeBytes" to file.length().toDouble(),
      "fileSha256" to fileSha,
      "payloadSha256" to payloadSha,
      "hasPasswordWrap" to (root.has("wrappedByPassword") || root.optJSONObject("wrappedAutoRsa")?.optJSONObject("keyBundle")?.has("wrappedByPassword") == true),
      "hasRecoveryKeyWrap" to (root.has("wrappedByRecoveryKey") || root.optJSONObject("wrappedAutoRsa")?.optJSONObject("keyBundle")?.has("wrappedByRecoveryKey") == true),
      "error" to if (integrityOk) null else "Backup file checksum verification failed."
    )
  }
}
