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
import javax.crypto.BadPaddingException
import javax.crypto.Cipher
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
    // OWASP-recommended PBKDF2-HMAC-SHA256 work factor for new backups.
    // Readers honour the iteration count stored in each envelope/bundle, so
    // backups created with the previous 120_000 factor remain readable.
    private const val BACKUP_KDF_ITERATIONS = 600_000
    // Upper bound accepted from an untrusted envelope/bundle: prevents a
    // crafted file from hanging restore with an absurd derivation cost.
    private const val MAX_BACKUP_KDF_ITERATIONS = 2_000_000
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
      require(inputFile.canonicalPath != outputFile.canonicalPath) {
        "Encrypted output must differ from plaintext input"
      }

      val secretKey = getOrCreateVaultKey()
      // Fresh 96-bit SecureRandom nonce for every file: never reused with
      // the vault key, and the 128-bit GCM tag is appended by doFinal().
      val iv = ByteArray(GCM_IV_LENGTH_BYTES).also { SecureRandom().nextBytes(it) }
      val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION).apply {
        init(Cipher.ENCRYPT_MODE, secretKey, GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
      }

      val plaintextBytes = streamCipherToTempFile(inputFile, outputFile, cipher)
      mapOf(
        "algorithm" to "AES-256-GCM",
        "ivBase64" to Base64.encodeToString(iv, Base64.NO_WRAP),
        "keyAlias" to VAULT_KEY_ALIAS,
        "plaintextBytes" to plaintextBytes.toDouble(),
        "encryptedBytes" to outputFile.length().toDouble()
      )
    }

    AsyncFunction("decryptFile") { inputPath: String, outputPath: String, ivBase64: String ->
      val inputFile = resolveSafeFile(inputPath)
      val outputFile = resolveSafeFile(outputPath)
      require(inputFile.exists() && inputFile.isFile) { "Encrypted file missing" }
      require(inputFile.canonicalPath != outputFile.canonicalPath) {
        "Decrypted output must differ from encrypted input"
      }
      require(inputFile.length() > GCM_TAG_LENGTH_BITS / 8) {
        "Encrypted file is too short to contain an authentication tag"
      }

      val iv = try {
        Base64.decode(ivBase64.trim(), Base64.NO_WRAP)
      } catch (_: IllegalArgumentException) {
        throw IllegalArgumentException("Invalid AES-GCM IV encoding")
      }
      require(iv.size == GCM_IV_LENGTH_BYTES) { "Invalid AES-GCM IV length" }

      // Try portable Vault Key first, then fall back to legacy AndroidKeyStore
      // master key. A corrupt vault-key file must not block legacy decryption,
      // so this lookup is non-strict; key creation/export stay strict.
      val candidateKeys = buildList<SecretKey> {
        getExistingVaultKey(strict = false)?.let { add(it) }
        getExistingMasterKey()?.let { add(it) }
      }
      if (candidateKeys.isEmpty()) {
        throw IllegalStateException("Encryption key missing from Android Keystore")
      }

      var lastAuthError: Throwable? = null
      for (candidate in candidateKeys) {
        val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION).apply {
          init(Cipher.DECRYPT_MODE, candidate, GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
        }
        try {
          // Plaintext is committed only after doFinal() verifies the GCM
          // tag; tampered ciphertext throws and the temp file is removed.
          streamCipherToTempFile(inputFile, outputFile, cipher)
          return@AsyncFunction outputFile.absolutePath
        } catch (t: AEADBadTagException) {
          lastAuthError = t
        } catch (t: BadPaddingException) {
          lastAuthError = t
        }
      }
      throw (lastAuthError
        ?: IllegalStateException("Decryption or authentication tag verification failed."))
    }

    AsyncFunction("hasVaultKey") {
      try {
        getVaultKeyFile().let { it.exists() && it.isFile }
      } catch (_: Throwable) {
        false
      }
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
        ?: throw IllegalStateException("Backup private key bytes unavailable")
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
      val bundleCheck = try {
        JSONObject(wrappedPrivateKeyBundleJson)
      } catch (_: Throwable) {
        throw IllegalArgumentException("Backup security bundle is malformed")
      }
      require(
        bundleCheck.optJSONObject("wrappedByPassword") != null &&
          bundleCheck.optJSONObject("wrappedByRecoveryKey") != null &&
          bundleCheck.optString("privateKeyIvBase64").isNotBlank() &&
          bundleCheck.optString("encryptedPrivateKeyBase64").isNotBlank()
      ) { "Backup security bundle is incomplete; set up backup security again" }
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
      val isRecovery = credentialType == "recovery_key"
      val credBytes = if (isRecovery) {
        normalizeRecoveryKey(credential).toByteArray(Charsets.UTF_8)
      } else {
        credential.toByteArray(Charsets.UTF_8)
      }
      require(credBytes.isNotEmpty()) { "Backup credential is required" }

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
            validatedIterations(keyBundle.optInt("iterations", BACKUP_KDF_ITERATIONS))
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
          unwrapKeyWithSecret(
            slot,
            credBytes,
            validatedIterations(root.optInt("iterations", BACKUP_KDF_ITERATIONS))
          )
        }
      } catch (_: AEADBadTagException) {
        throw IllegalStateException(
          if (isRecovery) "Invalid Recovery Key." else "Incorrect backup password."
        )
      } finally {
        Arrays.fill(credBytes, 0)
      }

      try {
        require(dek.size == 32) { "Unwrapped backup key has an invalid length" }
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

  /**
   * Streams [inputFile] through [cipher] into a temp file beside
   * [outputFile] and commits it only after doFinal() succeeds. For GCM
   * decryption doFinal() is where the authentication tag is verified, so
   * unauthenticated plaintext is never exposed at the destination path.
   * (CipherInputStream is avoided: some providers swallow AEAD tag
   * failures instead of throwing.)
   * Returns the number of input bytes processed.
   */
  private fun streamCipherToTempFile(
    inputFile: File,
    outputFile: File,
    cipher: Cipher,
  ): Long {
    val parent = outputFile.absoluteFile.parentFile
      ?: throw IllegalStateException("Output path has no parent directory")
    parent.mkdirs()
    val tempOut = File(parent, "${outputFile.name}.tmp")
    var processed = 0L
    try {
      FileInputStream(inputFile).use { input ->
        FileOutputStream(tempOut).use { fos ->
          val buffer = ByteArray(BUFFER_SIZE)
          var read = input.read(buffer)
          while (read != -1) {
            processed += read
            val chunk = cipher.update(buffer, 0, read)
            if (chunk != null && chunk.isNotEmpty()) fos.write(chunk)
            read = input.read(buffer)
          }
          val tail = cipher.doFinal()
          if (tail.isNotEmpty()) fos.write(tail)
          fos.flush()
          fos.fd.sync()
        }
      }
      commitTempFile(tempOut, outputFile)
    } catch (t: Throwable) {
      tempOut.delete()
      throw t
    }
    return processed
  }

  /** Replaces [target] with [tempOut], preferring an atomic rename. */
  private fun commitTempFile(tempOut: File, target: File) {
    if (tempOut.renameTo(target)) return
    if (target.exists()) target.delete()
    check(tempOut.renameTo(target)) { "Failed to commit file artifact" }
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

  /**
   * Returns the unwrapped vault key, or null when no vault key has been
   * created yet. When a vault-key file exists but cannot be unwrapped the
   * key material is corrupt or its Keystore master key is gone: in strict
   * mode this throws instead of silently minting a replacement key, which
   * would orphan every file encrypted under the original key.
   */
  private fun getExistingVaultKey(strict: Boolean = true): SecretKey? {
    val file = try {
      getVaultKeyFile()
    } catch (t: Throwable) {
      if (strict) throw t
      return null
    }
    if (!file.exists() || !file.isFile) return null

    fun corrupt(): SecretKey? {
      if (strict) {
        throw IllegalStateException(
          "Vault key exists but cannot be unwrapped; refusing to replace it. " +
            "Restore from an encrypted backup to recover the original key."
        )
      }
      return null
    }

    val masterKey = getExistingMasterKey() ?: return corrupt()
    val payload = try {
      file.readBytes()
    } catch (_: Throwable) {
      return corrupt()
    }
    if (payload.size <= GCM_IV_LENGTH_BYTES + GCM_TAG_LENGTH_BITS / 8) return corrupt()
    val iv = payload.copyOfRange(0, GCM_IV_LENGTH_BYTES)
    val cipherBytes = payload.copyOfRange(GCM_IV_LENGTH_BYTES, payload.size)
    return try {
      val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION).apply {
        init(Cipher.DECRYPT_MODE, masterKey, GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
      }
      val rawKey = cipher.doFinal(cipherBytes)
      try {
        if (rawKey.size != 32) return corrupt()
        SecretKeySpec(rawKey, "AES")
      } finally {
        Arrays.fill(rawKey, 0)
      }
    } catch (_: Throwable) {
      corrupt()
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
    try {
      FileOutputStream(tmp).use { fos ->
        fos.write(iv)
        fos.write(wrapped)
        fos.flush()
        fos.fd.sync()
      }
      commitTempFile(tmp, outFile)
    } catch (t: Throwable) {
      tmp.delete()
      throw t
    }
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
    Arrays.fill(raw, 0)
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
      Arrays.fill(t, 0)
      Arrays.fill(u, 0)
      offset += copyLen
    }
    Arrays.fill(intBlock, 0)
    return dk
  }

  private fun validatedIterations(iterations: Int): Int {
    require(iterations in 1..MAX_BACKUP_KDF_ITERATIONS) {
      "Unsupported backup KDF iteration count"
    }
    return iterations
  }

  private fun aesGcmEncrypt(keyBytes: ByteArray, plain: ByteArray): Pair<ByteArray, ByteArray> {
    require(keyBytes.size == 32) { "AES-256 key required" }
    val iv = ByteArray(GCM_IV_LENGTH_BYTES)
    SecureRandom().nextBytes(iv)
    val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION).apply {
      init(Cipher.ENCRYPT_MODE, SecretKeySpec(keyBytes, "AES"), GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
    }
    return Pair(iv, cipher.doFinal(plain))
  }

  private fun aesGcmDecrypt(keyBytes: ByteArray, iv: ByteArray, cipherBytes: ByteArray): ByteArray {
    require(keyBytes.size == 32) { "AES-256 key required" }
    require(iv.size == GCM_IV_LENGTH_BYTES) { "Invalid AES-GCM IV" }
    require(cipherBytes.size > GCM_TAG_LENGTH_BITS / 8) {
      "Ciphertext too short to contain an authentication tag"
    }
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
    require(salt.size >= 16) { "Invalid backup KDF salt" }
    require(iv.size == GCM_IV_LENGTH_BYTES) { "Invalid backup key-wrap IV" }
    require(wrapped.size == 32 + GCM_TAG_LENGTH_BITS / 8) {
      "Invalid wrapped backup key length"
    }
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

  private fun canonicalSlot(slot: JSONObject?): String {
    if (slot == null) return "-"
    return listOf("saltBase64", "ivBase64", "wrappedDekBase64")
      .joinToString(".") { slot.optString(it, "") }
  }

  /**
   * Digest over the complete envelope, including the key-wrap slots that
   * the legacy fileSha256 does not cover. New backups carry it as
   * `envelopeSha256`; older backups without the field are still accepted
   * (their payload/metadata digest plus the GCM tags still authenticate
   * the contents), and older app versions ignore the extra field.
   */
  private fun computeEnvelopeSha256(root: JSONObject): String {
    val auto = root.optJSONObject("wrappedAutoRsa")
    val bundle = auto?.optJSONObject("keyBundle")
    val canonical = listOf(
      root.optString("magic", ""),
      root.optInt("formatVersion", 0).toString(),
      root.optString("backupId", ""),
      root.optLong("createdAt", 0L).toString(),
      root.optString("algorithm", ""),
      root.optString("kdf", ""),
      root.optInt("iterations", 0).toString(),
      root.optString("payloadIvBase64", ""),
      root.optString("ciphertextBase64", ""),
      root.optString("payloadSha256", ""),
      root.optString("fileSha256", ""),
      canonicalSlot(root.optJSONObject("wrappedByPassword")),
      canonicalSlot(root.optJSONObject("wrappedByRecoveryKey")),
      auto?.optString("rsaWrappedDekBase64", "") ?: "-",
      bundle?.optInt("formatVersion", 0)?.toString() ?: "-",
      bundle?.optString("kdf", "") ?: "-",
      bundle?.optInt("iterations", 0)?.toString() ?: "-",
      canonicalSlot(bundle?.optJSONObject("wrappedByPassword")),
      canonicalSlot(bundle?.optJSONObject("wrappedByRecoveryKey")),
      bundle?.optString("privateKeyIvBase64", "") ?: "-",
      bundle?.optString("encryptedPrivateKeyBase64", "") ?: "-",
    ).joinToString("|")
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
    envelope.put("envelopeSha256", computeEnvelopeSha256(envelope))

    outFile.parentFile?.mkdirs()
    val tmp = File(outFile.parentFile, "${outFile.name}.tmp")
    try {
      FileOutputStream(tmp).use { fos ->
        fos.write(envelope.toString().toByteArray(Charsets.UTF_8))
        fos.flush()
        fos.fd.sync()
      }
      commitTempFile(tmp, outFile)
    } catch (t: Throwable) {
      tmp.delete()
      throw t
    }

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
    // Fields defaulted above only for legacy envelopes that omit them; a
    // present-but-wrong value is rejected rather than silently accepted.
    if (algorithm != "AES-256-GCM" || kdf != BACKUP_KDF ||
      iterations !in 1..MAX_BACKUP_KDF_ITERATIONS
    ) {
      return mapOf("valid" to false, "error" to "Unsupported backup encryption parameters.", "unsupportedVersion" to false)
    }
    val payloadIvBytes = try {
      Base64.decode(payloadIv, Base64.NO_WRAP)
    } catch (_: IllegalArgumentException) {
      return mapOf("valid" to false, "error" to "Corrupted backup envelope metadata.", "unsupportedVersion" to false)
    }
    if (payloadIvBytes.size != GCM_IV_LENGTH_BYTES || ciphertext.length < 24) {
      return mapOf("valid" to false, "error" to "Corrupted backup envelope metadata.", "unsupportedVersion" to false)
    }
    val hasPasswordWrap = root.optJSONObject("wrappedByPassword") != null ||
      root.optJSONObject("wrappedAutoRsa")?.optJSONObject("keyBundle")
        ?.optJSONObject("wrappedByPassword") != null
    val hasRecoveryKeyWrap = root.optJSONObject("wrappedByRecoveryKey") != null ||
      root.optJSONObject("wrappedAutoRsa")?.optJSONObject("keyBundle")
        ?.optJSONObject("wrappedByRecoveryKey") != null
    if (!hasPasswordWrap && !hasRecoveryKeyWrap) {
      return mapOf("valid" to false, "error" to "Backup has no unlock method.", "unsupportedVersion" to false)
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
    val storedEnvelopeSha = root.optString("envelopeSha256", "")
    val envelopeOk = storedEnvelopeSha.isBlank() ||
      computeEnvelopeSha256(root).equals(storedEnvelopeSha, ignoreCase = true)
    val integrityOk = actualPayloadSha.equals(payloadSha, ignoreCase = true) &&
      actualFileSha.equals(fileSha, ignoreCase = true) && envelopeOk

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
      "hasPasswordWrap" to hasPasswordWrap,
      "hasRecoveryKeyWrap" to hasRecoveryKeyWrap,
      "legacyEnvelope" to storedEnvelopeSha.isBlank(),
      "error" to if (integrityOk) null else "Backup file checksum verification failed."
    )
  }
}
