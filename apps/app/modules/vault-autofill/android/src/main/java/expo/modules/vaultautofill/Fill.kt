package expo.modules.vaultautofill

import android.app.Activity
import android.content.Context
import android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import org.json.JSONObject
import java.io.Closeable
import java.io.File
import java.time.Instant
import java.util.Base64
import java.util.UUID
import javax.crypto.Cipher

/** Item aberto: só existe na memória, com a janela aberta. */
class Opened(val row: Row, val content: JSONObject) {
  val entry = Content.entry(row.id, content)
  val username: String get() = content.optString("username")
  val password: String get() = content.optString("password")
}

/** O cofre aberto pela digital. Fechar zera a chave. */
class OpenVault(private val store: FillStore, private val vaultId: String, private val key: ByteArray) : Closeable {
  private fun open(row: Row): Opened? = try {
    Opened(row, Seal.openItem(key, ItemIds(vaultId, row.id, row.version), row.sealed))
  } catch (_: VaultOpenException) {
    null // Uma linha ilegível não derruba as outras.
  }

  val writable get() = store.writable()
  fun find(id: String): Opened? = store.rows().find { it.id == id }?.let(::open)
  fun logins(): List<Opened> = store.rows().mapNotNull(::open).filter { it.content.optString("kind") == "login" }

  /** Grava na fila, no disco, antes de voltar. */
  fun save(old: Opened?, content: JSONObject): Opened {
    check(writable) { "cofre só para leitura" }
    if (old != null && old.content === content) return old
    val ids = ItemIds(vaultId, old?.row?.id ?: UUID.randomUUID().toString(), UUID.randomUUID().toString())
    val row = Row(ids.itemId, ids.versionId, FillStore.nextTime(old?.row?.createdAt, Instant.now()), Seal.sealItem(key, ids, content))
    store.enqueue(vaultId, row, Content.entry(row.id, content))
    return Opened(row, content)
  }

  override fun close() = key.fill(0)
}

sealed interface Unlock {
  class Ok(val vault: OpenVault) : Unlock
  data object Cancel : Unlock
  /** digital nova no aparelho, ou preenchimento desligado: só o app religa */
  data object Changed : Unlock
  data class Failed(val message: String) : Unlock
}

/** O preenchimento neste aparelho: a chave do cofre embrulhada pela digital e os arquivos. */
object Fill {
  val supported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
  @Volatile private var made: FillStore? = null

  private fun dir(context: Context) = File(context.applicationContext.noBackupFilesDir, "preenchimento")
  private fun keyFile(context: Context) = File(dir(context), "chave")
  fun store(context: Context): FillStore = made ?: synchronized(this) { made ?: FillStore(dir(context), Keys.index).also { made = it } }

  private class Wrapped(val vaultId: String, val iv: ByteArray, val data: ByteArray)

  private fun wrapped(context: Context): Wrapped? = runCatching {
    val j = JSONObject(keyFile(context).readText())
    Wrapped(j.getString("vaultId"), Base64.getDecoder().decode(j.getString("iv")), Base64.getDecoder().decode(j.getString("data")))
  }.getOrNull()

  /** Qual cofre está ligado aqui. */
  fun armedFor(context: Context): String? = if (supported) wrapped(context)?.vaultId else null
  /** A digital ainda abre a chave? */
  fun valid(context: Context): Boolean = wrapped(context)?.let { runCatching { Keys.fillCipher(it.iv) }.isSuccess } ?: false

  fun arm(activity: Activity, vaultId: String, key: ByteArray, done: (String) -> Unit) {
    val cipher = try {
      Keys.newFillCipher()
    } catch (_: Exception) {
      return done("unavailable")
    }
    ask(activity, cipher, "Ligar o preenchimento", "A digital abre o cofre ao preencher", CancellationSignal()) { opened, error ->
      if (opened == null) done(if (error == null) "cancel" else "error")
      else done(runCatching {
        val data = opened.doFinal(key)
        val text = JSONObject().put("vaultId", vaultId).put("iv", Base64.getEncoder().encodeToString(opened.iv)).put("data", Base64.getEncoder().encodeToString(data)).toString()
        dir(activity).mkdirs()
        keyFile(activity).writeText(text)
        "ok"
      }.getOrDefault("error"))
    }
  }

  fun unlock(activity: Activity, title: String, subtitle: String, stop: CancellationSignal, done: (Unlock) -> Unit) {
    val wrapped = wrapped(activity)
    val store = store(activity)
    if (wrapped == null || store.vaultId() != wrapped.vaultId) return done(Unlock.Changed)
    val cipher = try {
      Keys.fillCipher(wrapped.iv)
    } catch (_: Exception) {
      return done(Unlock.Changed)
    }
    ask(activity, cipher, title, subtitle, stop) { opened, error ->
      done(
        when {
          error != null -> Unlock.Failed(error)
          opened == null -> Unlock.Cancel
          else -> runCatching { Unlock.Ok(OpenVault(store, wrapped.vaultId, opened.doFinal(wrapped.data))) }.getOrDefault(Unlock.Changed)
        },
      )
    }
  }

  /** (cifra, null): digital aceita; (null, null): desistiu; (null, texto): o aparelho recusou. */
  private fun ask(activity: Activity, cipher: Cipher, title: String, subtitle: String, stop: CancellationSignal, done: (Cipher?, String?) -> Unit) {
    val prompt = BiometricPrompt.Builder(activity).setTitle(title).setSubtitle(subtitle)
      .apply { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) setAllowedAuthenticators(BIOMETRIC_STRONG) }
      .setConfirmationRequired(false)
      .setNegativeButton("Cancelar", activity.mainExecutor) { _, _ -> done(null, null) }
      .build()
    prompt.authenticate(BiometricPrompt.CryptoObject(cipher), stop, activity.mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
      override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) = done(result.cryptoObject!!.cipher, null)
      override fun onAuthenticationError(code: Int, message: CharSequence) {
        val gaveUp = code == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || code == BiometricPrompt.BIOMETRIC_ERROR_CANCELED || code == BiometricPrompt.BIOMETRIC_ERROR_TIMEOUT
        done(null, if (gaveUp) null else message.toString())
      }
    })
  }

  /** Desliga e apaga as cópias. A fila que o app não recolheu fica, cifrada. */
  fun forget(context: Context) {
    keyFile(context).delete()
    store(context).wipe()
    runCatching { Keys.forget() }
  }
}
