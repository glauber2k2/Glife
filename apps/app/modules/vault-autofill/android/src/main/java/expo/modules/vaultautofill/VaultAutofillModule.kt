package expo.modules.vaultautofill

import android.app.StatusBarManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.autofill.AutofillManager
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Base64

class VaultAutofillModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("VaultAutofill")

    AsyncFunction("status") {
      mapOf(
        "supported" to Fill.supported,
        "vaultId" to Fill.armedFor(context),
        "valid" to (Fill.armedFor(context) != null && Fill.valid(context)),
        "service" to (context.getSystemService(AutofillManager::class.java)?.let { runCatching { it.hasEnabledAutofillServices() }.getOrDefault(false) } ?: false),
        "chrome" to chromeMode(),
        "tile" to (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU),
      )
    }

    AsyncFunction("arm") { vaultId: String, key: String, promise: Promise ->
      val bytes = Base64.getDecoder().decode(key)
      Fill.arm(appContext.throwingActivity, vaultId, bytes) {
        bytes.fill(0)
        promise.resolve(it)
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("forget") { Fill.forget(context) }
    AsyncFunction("publishMirror") { json: String -> Fill.store(context).publishMirror(json) }
    AsyncFunction("publishIndex") { json: String -> Fill.store(context).publishIndex(json) }
    AsyncFunction("queued") {
      Fill.store(context).queued().map { mapOf("id" to it.getString("version"), "vaultId" to it.getString("vaultId"), "itemId" to it.getString("id"), "sealed" to it.getString("sealed"), "createdAt" to it.getString("createdAt")) }
    }
    AsyncFunction("ack") { versions: List<String> -> Fill.store(context).ack(versions.toSet()) }

    AsyncFunction("openSettings") {
      open(Intent(Settings.ACTION_REQUEST_SET_AUTOFILL_SERVICE, Uri.parse("package:${context.packageName}")))
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("openChrome") {
      open(Intent(Intent.ACTION_APPLICATION_PREFERENCES).addCategory(Intent.CATEGORY_DEFAULT).addCategory(Intent.CATEGORY_APP_BROWSER).addCategory(Intent.CATEGORY_PREFERENCE).setPackage(CHROME))
    }.runOnQueue(Queues.MAIN)

    /** O Android mostra a própria pergunta. true: o botão está no painel. */
    AsyncFunction("addTile") { promise: Promise ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return@AsyncFunction promise.resolve(false)
      context.getSystemService(StatusBarManager::class.java).requestAddTileService(
        ComponentName(context, SenhasTile::class.java), "Senhas", Icon.createWithResource(context, R.drawable.vault_key_round), context.mainExecutor,
      ) { promise.resolve(it == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED || it == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED) }
    }.runOnQueue(Queues.MAIN)
  }

  private fun open(intent: Intent): Boolean = runCatching { appContext.throwingActivity.startActivity(intent) }.isSuccess

  /** O próprio Chrome informa se usa o serviço do Android. null: sem Chrome, ou versão que não informa. */
  private fun chromeMode(): Boolean? = runCatching {
    val uri = Uri.Builder().scheme("content").authority("$CHROME.AutofillThirdPartyModeContentProvider").path("autofill_third_party_mode").build()
    context.contentResolver.query(uri, arrayOf(MODE), null, null, null)?.use { if (it.moveToFirst()) it.getInt(it.getColumnIndexOrThrow(MODE)) != 0 else null }
  }.getOrNull()

  private companion object {
    const val CHROME = "com.android.chrome"
    const val MODE = "autofill_third_party_state"
  }
}
