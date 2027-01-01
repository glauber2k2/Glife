package expo.modules.vaultautofill

import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.security.keystore.UserNotAuthenticatedException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Chaves que nunca saem do aparelho (Android Keystore). */
object Keys {
  private const val FILL = "glife.vault.fill.v1"
  private const val INDEX = "glife.vault.index.v1"
  private const val USES = KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
  private val store get() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

  private fun make(name: String, more: KeyGenParameterSpec.Builder.() -> Unit): SecretKey = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
    init(KeyGenParameterSpec.Builder(name, USES).setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).apply(more).build())
    generateKey()
  }

  private fun cipher() = Cipher.getInstance("AES/GCM/NoPadding")

  /** Chave nova, que só trabalha logo depois da digital e morre se outra digital for cadastrada. */
  fun newFillCipher(): Cipher {
    store.deleteEntry(FILL)
    val key = make(FILL) {
      setUserAuthenticationRequired(true)
      setInvalidatedByBiometricEnrollment(true)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
    }
    return cipher().apply { init(Cipher.ENCRYPT_MODE, key) }
  }

  /** Lança se a chave sumiu ou foi anulada. */
  fun fillCipher(iv: ByteArray): Cipher {
    val key = store.getKey(FILL, null) as? SecretKey ?: throw java.security.InvalidKeyException()
    return cipher().apply { init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv)) }
  }

  fun forget() {
    store.deleteEntry(FILL)
    store.deleteEntry(INDEX)
  }

  val index = object : IndexCipher {
    private fun key() = store.getKey(INDEX, null) as? SecretKey ?: make(INDEX) { setUnlockedDeviceRequired(true) }

    override fun seal(plain: ByteArray): ByteArray = try {
      sealWith(key(), plain)
    } catch (e: java.security.InvalidKeyException) {
      // Só o aparelho bloqueado: a chave continua boa.
      if (e is UserNotAuthenticatedException) throw e
      // Chave estragada: o índice é refeito, e a fila não depende dela para voltar ao app.
      store.deleteEntry(INDEX)
      sealWith(key(), plain)
    }

    private fun sealWith(key: SecretKey, plain: ByteArray) = cipher().run {
      init(Cipher.ENCRYPT_MODE, key)
      iv + doFinal(plain)
    }

    override fun open(sealed: ByteArray): ByteArray = cipher().run {
      init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, sealed, 0, 12))
      doFinal(sealed, 12, sealed.size - 12)
    }
  }
}
