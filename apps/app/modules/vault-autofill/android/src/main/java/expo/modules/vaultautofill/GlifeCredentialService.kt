package expo.modules.vaultautofill

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.CancellationSignal
import android.os.OutcomeReceiver
import androidx.annotation.RequiresApi
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.CreateCredentialUnknownException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.provider.Action
import androidx.credentials.provider.BeginCreateCredentialRequest
import androidx.credentials.provider.BeginCreateCredentialResponse
import androidx.credentials.provider.BeginCreatePasswordCredentialRequest
import androidx.credentials.provider.BeginGetCredentialRequest
import androidx.credentials.provider.BeginGetCredentialResponse
import androidx.credentials.provider.BeginGetPasswordOption
import androidx.credentials.provider.CallingAppInfo
import androidx.credentials.provider.CreateEntry
import androidx.credentials.provider.CredentialProviderService
import androidx.credentials.provider.PasswordCredentialEntry
import androidx.credentials.provider.ProviderClearCredentialStateRequest

/** Um navegador conhecido diz o site; qualquer outro é o próprio app. */
@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
fun callerTarget(context: Context, caller: CallingAppInfo): Target? {
  val origin = if (caller.isOriginPopulated()) runCatching { caller.getOrigin(Browsers.json(context)) }.getOrNull() ?: return null else null
  return resolveTarget(context, caller.packageName, origin?.substringBefore(":", "")?.let { scheme -> "$scheme://${origin.substringAfter("://").substringBefore('/').substringBefore(':')}" })
}

/** Apps que pedem a senha pelo Credential Manager (Android 14+). Só senhas: as chaves de acesso ficam no gerenciador delas. */
@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
class GlifeCredentialService : CredentialProviderService() {
  override fun onBeginGetCredentialRequest(request: BeginGetCredentialRequest, cancellationSignal: CancellationSignal, callback: OutcomeReceiver<BeginGetCredentialResponse, GetCredentialException>) {
    callback.onResult(runCatching { offers(request) }.getOrNull() ?: BeginGetCredentialResponse())
  }

  private fun offers(request: BeginGetCredentialRequest): BeginGetCredentialResponse? {
    val caller = request.callingAppInfo ?: return null
    val options = request.beginGetCredentialOptions.filterIsInstance<BeginGetPasswordOption>()
    if (options.isEmpty() || caller.packageName == packageName || Fill.armedFor(this) == null) return null
    val target = callerTarget(this, caller) ?: return null
    val response = BeginGetCredentialResponse.Builder()
    for (option in options) for (hit in findEntries(Fill.store(this).entries(), target)) {
      if (hit.entry.username.isEmpty() || (option.allowedUserIds.isNotEmpty() && hit.entry.username !in option.allowedUserIds)) continue
      response.addCredentialEntry(PasswordCredentialEntry.Builder(this, hit.entry.username, pending(this, credential(FillActivity::class.java).putExtra("item", hit.entry.id)), option).setDisplayName(hit.entry.name).build())
    }
    return response.addAction(Action("Buscar no Glife", pending(this, credential(PickActivity::class.java)))).build()
  }

  private fun credential(window: Class<*>) = Intent(this, window).putExtra("credential", true)

  override fun onBeginCreateCredentialRequest(request: BeginCreateCredentialRequest, cancellationSignal: CancellationSignal, callback: OutcomeReceiver<BeginCreateCredentialResponse, CreateCredentialException>) {
    if (request !is BeginCreatePasswordCredentialRequest || Fill.armedFor(this) == null || !Fill.store(this).writable()) return callback.onError(CreateCredentialUnknownException())
    callback.onResult(BeginCreateCredentialResponse(listOf(CreateEntry("Cofre do Glife", pending(this, credential(SaveActivity::class.java))))))
  }

  override fun onClearCredentialStateRequest(request: ProviderClearCredentialStateRequest, cancellationSignal: CancellationSignal, callback: OutcomeReceiver<Void?, ClearCredentialException>) = callback.onResult(null)
}
