package expo.modules.vaultdevice

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import android.view.WindowManager
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException

private const val PICK = 7301
private const val KEEP = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION

class VaultDeviceModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private val clipboard
    get() = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager

  private val main = Handler(Looper.getMainLooper())
  private var clear: Runnable? = null
  private var picking: Promise? = null
  private var screenOff: BroadcastReceiver? = null

  override fun definition() = ModuleDefinition {
    Name("VaultDevice")
    Events("onScreenOff")

    OnCreate {
      val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) = sendEvent("onScreenOff")
      }
      ContextCompat.registerReceiver(context, receiver, IntentFilter(Intent.ACTION_SCREEN_OFF), ContextCompat.RECEIVER_NOT_EXPORTED)
      screenOff = receiver
    }

    OnDestroy {
      screenOff?.let { runCatching { appContext.reactContext?.unregisterReceiver(it) } }
      screenOff = null
    }

    // Sem print nem prévia nos recentes: ligado só nas telas do cofre.
    AsyncFunction("setSecure") { on: Boolean ->
      val window = appContext.currentActivity?.window ?: return@AsyncFunction
      if (on) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE) else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }.runOnQueue(Queues.MAIN)

    // Marcado como sensível: o Android não mostra o texto no aviso de "copiado". Limpa sozinho, mesmo fora do app.
    AsyncFunction("copySensitive") { text: String, clearAfterMs: Double ->
      val clip = ClipData.newPlainText("", text)
      val flag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) ClipDescription.EXTRA_IS_SENSITIVE else "android.content.extra.IS_SENSITIVE"
      clip.description.extras = PersistableBundle().apply { putBoolean(flag, true) }
      clipboard.setPrimaryClip(clip)
      clear?.let { main.removeCallbacks(it) }
      val task = Runnable { clearIfOurs(text) }
      clear = task
      main.postDelayed(task, clearAfterMs.toLong())
    }.runOnQueue(Queues.MAIN)

    // Um arquivo novo no lugar que o dono escolher (ex.: Google Drive), com permissão para regravar depois.
    AsyncFunction("pickTarget") { name: String, promise: Promise ->
      picking?.resolve(null)
      picking = promise
      val intent = Intent(Intent.ACTION_CREATE_DOCUMENT)
        .addCategory(Intent.CATEGORY_OPENABLE)
        .setType("application/octet-stream")
        .putExtra(Intent.EXTRA_TITLE, name)
        .addFlags(KEEP or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
      try {
        appContext.throwingActivity.startActivityForResult(intent, PICK)
      } catch (e: Exception) {
        picking = null
        promise.reject(CodedException("ERR_PICK", "Seletor indisponível", null))
      }
    }

    OnActivityResult { _, result ->
      if (result.requestCode != PICK) return@OnActivityResult
      val promise = picking ?: return@OnActivityResult
      picking = null
      val uri = result.data?.data
      if (result.resultCode != Activity.RESULT_OK || uri == null) {
        promise.resolve(null)
        return@OnActivityResult
      }
      try {
        context.contentResolver.takePersistableUriPermission(uri, KEEP)
        promise.resolve(uri.toString())
      } catch (e: SecurityException) {
        promise.reject(CodedException("ERR_KEEP", "Este lugar não deixa regravar depois", null))
      }
    }

    AsyncFunction("persisted") { uri: String ->
      val target = Uri.parse(uri)
      context.contentResolver.persistedUriPermissions.any { it.uri == target && it.isReadPermission && it.isWritePermission }
    }

    AsyncFunction("release") { uri: String ->
      runCatching { context.contentResolver.releasePersistableUriPermission(Uri.parse(uri), KEEP) }
      Unit
    }

    // "wt": corta o que havia, senão um texto menor deixaria sobra do anterior no fim.
    AsyncFunction("write") { uri: String, text: String ->
      val out = context.contentResolver.openOutputStream(Uri.parse(uri), "wt") ?: throw IOException("Arquivo indisponível")
      out.use { it.write(text.toByteArray(Charsets.UTF_8)) }
    }

    AsyncFunction("read") { uri: String ->
      val input = context.contentResolver.openInputStream(Uri.parse(uri)) ?: throw IOException("Arquivo indisponível")
      input.use { it.readBytes().toString(Charsets.UTF_8) }
    }
  }

  /** Com o app fora da tela o Android não deixa ler a área de transferência: na dúvida, limpa. */
  private fun clearIfOurs(text: String) {
    clear = null
    val now = runCatching { clipboard.primaryClip?.getItemAt(0)?.text?.toString() }.getOrNull()
    if (now != null && now != text) return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) clipboard.clearPrimaryClip() else clipboard.setPrimaryClip(ClipData.newPlainText("", ""))
  }
}
