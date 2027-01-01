package expo.modules.vaultautofill

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.BlendMode
import android.graphics.drawable.Icon
import android.os.Build
import android.os.CancellationSignal
import android.service.autofill.AutofillService
import android.service.autofill.Dataset
import android.service.autofill.FillCallback
import android.service.autofill.FillRequest
import android.service.autofill.FillResponse
import android.service.autofill.InlinePresentation
import android.service.autofill.SaveCallback
import android.service.autofill.SaveInfo
import android.service.autofill.SaveRequest
import android.view.autofill.AutofillId
import android.view.autofill.AutofillValue
import android.widget.RemoteViews
import androidx.annotation.RequiresApi
import androidx.autofill.inline.UiVersions
import androidx.autofill.inline.v1.InlineSuggestionUi
import java.util.concurrent.atomic.AtomicInteger
import java.util.regex.Pattern

/** O que foi digitado e espera a digital para entrar no cofre. Só na memória deste processo. */
object PendingSave {
  class Typing(val target: Target, val username: String, val password: String)
  private val waiting = HashMap<Int, Typing>()
  private val next = AtomicInteger()

  @Synchronized fun put(t: Typing): Int {
    waiting.clear() // Uma pergunta por vez: a anterior já foi respondida ou abandonada.
    return next.incrementAndGet().also { waiting[it] = t }
  }
  @Synchronized fun take(id: Int): Typing? = waiting.remove(id)
}

class GlifeAutofillService : AutofillService() {
  override fun onFillRequest(request: FillRequest, cancel: CancellationSignal, callback: FillCallback) {
    callback.onSuccess(runCatching { respond(request) }.getOrNull())
  }

  private fun respond(request: FillRequest): FillResponse? {
    val structure = request.fillContexts.last().structure
    val pkg = structure.activityComponent.packageName
    // Nada nas telas do próprio Glife: ali se digitam a senha-mestra e as senhas novas.
    if (!Fill.supported || pkg == packageName || Fill.armedFor(this) == null) return null
    val fields = findLogin(readScreen(structure, false)) ?: return null
    val target = resolveTarget(this, pkg, fields.all.first().site) ?: return null
    val store = Fill.store(this)
    val hits = findEntries(store.entries(), target).take(MAX)
    if (hits.isEmpty() && !fields.certain) return null

    val response = FillResponse.Builder()
    val strip = Strip(this, request)
    val extras = { intent: Intent -> intent.putPlace(pkg, target).putFields(fields) }
    if (fields.fresh.isNotEmpty() && store.writable() && (target as? Target.Site)?.secure != false)
      response.addDataset(suggestion(fields, strip, "Criar senha", "", extras(window(CreateActivity::class.java)), null, fields.fresh))
    for (hit in hits)
      response.addDataset(suggestion(fields, strip, hit.entry.username.ifEmpty { hit.entry.name }, hit.entry.name, extras(window(FillActivity::class.java)).putExtra("item", hit.entry.id), hit.entry.username, fields.all))
    response.addDataset(suggestion(fields, strip, "Buscar no Glife", "", extras(window(PickActivity::class.java)), null, fields.all))
    if (store.writable()) saveInfo(fields, request)?.let(response::setSaveInfo)
    return response.build()
  }

  /**
   * Quem abre a janela é o app que está na tela, e ele pode acrescentar dados ao pedido, mas não trocar os que já estão.
   * Por isso todos os que as janelas leem saem daqui preenchidos: sem isto, ele se passaria por outro app.
   */
  private fun window(type: Class<*>): Intent = Intent(this, type).putExtra("credential", false).putExtra("new", false)

  private fun suggestion(fields: LoginFields<AutofillId>, strip: Strip, title: String, detail: String, intent: Intent, username: String?, on: List<FieldNode<AutofillId>>): Dataset {
    val menu = RemoteViews(packageName, R.layout.vault_suggestion).apply {
      setTextViewText(R.id.vault_title, title)
      setTextViewText(R.id.vault_detail, detail)
      setViewVisibility(R.id.vault_detail, if (detail.isEmpty()) android.view.View.GONE else android.view.View.VISIBLE)
    }
    val inline = strip.next(title, detail)
    val set = Dataset.Builder(menu).setAuthentication(pending(this, intent).intentSender)
    for (field in on) {
      // Com o usuário já digitado, só continua à vista a conta que começa assim.
      val filter = if (username != null && field === fields.user) Pattern.compile(prefixPattern(username), Pattern.CASE_INSENSITIVE or Pattern.UNICODE_CASE) else ANY
      if (inline != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) set.setValue(field.id, null, filter, menu, inline) else set.setValue(field.id, null, filter, menu)
    }
    return set.build()
  }

  private fun saveInfo(fields: LoginFields<AutofillId>, request: FillRequest): SaveInfo? {
    val secrets = fields.fresh.ifEmpty { fields.passwords }
    val user = fields.user
    if (secrets.isEmpty()) {
      if (user == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
      // Usuário numa tela e senha na próxima: pergunta só no fim.
      return SaveInfo.Builder(SaveInfo.SAVE_DATA_TYPE_USERNAME, arrayOf(user.id)).setFlags(SaveInfo.FLAG_DELAY_SAVE).build()
    }
    val info = SaveInfo.Builder(SaveInfo.SAVE_DATA_TYPE_PASSWORD or if (user != null) SaveInfo.SAVE_DATA_TYPE_USERNAME else 0, secrets.map { it.id }.toTypedArray())
    user?.let { info.setOptionalIds(arrayOf(it.id)) }
    if (request.flags and FillRequest.FLAG_COMPATIBILITY_MODE_REQUEST == 0) info.setFlags(SaveInfo.FLAG_SAVE_ON_ALL_VIEWS_INVISIBLE)
    return info.build()
  }

  override fun onSaveRequest(request: SaveRequest, callback: SaveCallback) {
    val sender = runCatching {
      val structures = request.fillContexts.map { it.structure }
      val pkg = structures.last().activityComponent.packageName
      val typed = readTyped(structures.map { readScreen(it, true) }) ?: return@runCatching null
      val target = resolveTarget(this, pkg, typed.site) ?: return@runCatching null
      pending(this, window(SaveActivity::class.java).putExtra("typing", PendingSave.put(PendingSave.Typing(target, typed.username, typed.password)))).intentSender
    }.getOrNull()
    if (sender != null) callback.onSuccess(sender) else callback.onFailure("Não deu para ler a senha desta tela. Guarde pelo Glife, em Nova senha.")
  }

  private companion object {
    const val MAX = 5
    val ANY: Pattern = Pattern.compile(".*", Pattern.DOTALL)
  }
}

private val requests = AtomicInteger()

/** Alterável porque o Android acrescenta o pedido dele; o destino é sempre uma janela nossa, fechada para os outros apps. */
fun pending(context: Context, intent: Intent): PendingIntent =
  PendingIntent.getActivity(context, requests.incrementAndGet(), intent, PendingIntent.FLAG_CANCEL_CURRENT or if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)

// Pelo sistema passam só o lugar e os ids.
fun Intent.putPlace(pkg: String, target: Target): Intent = putExtra("pkg", pkg).putExtra("site", (target as? Target.Site)?.run { if (secure == null) host else (if (secure) "https://" else "http://") + host })
fun Intent.place(context: Context): Target? = getStringExtra("pkg")?.let { resolveTarget(context, it, getStringExtra("site")) }

private fun Intent.putFields(f: LoginFields<AutofillId>) = putExtra("user", f.user?.id)
  .putParcelableArrayListExtra("passwords", ArrayList(f.passwords.ifEmpty { f.fresh }.map { it.id })).putParcelableArrayListExtra("fresh", ArrayList(f.fresh.map { it.id }))
  .putExtra("limit", f.fresh.mapNotNull { it.maxLength }.minOrNull() ?: 0)

@Suppress("DEPRECATION")
fun Intent.dataset(context: Context, username: String, password: String): Dataset? {
  val set = Dataset.Builder(RemoteViews(context.packageName, R.layout.vault_suggestion))
  val user = getParcelableExtra<AutofillId>("user")
  // Na troca de senha, a conta guardada preenche a senha atual; a criada agora, a nova.
  val secrets = getParcelableArrayListExtra<AutofillId>(if (getBooleanExtra("new", false)) "fresh" else "passwords").orEmpty()
  var any = false
  if (user != null && username.isNotEmpty()) set.setValue(user, AutofillValue.forText(username)).also { any = true }
  for (id in secrets) set.setValue(id, AutofillValue.forText(password)).also { any = true }
  return if (any) set.build() else null
}

/** Sugestões na barra do teclado, quando ele as aceita (Android 11+). */
private class Strip(private val context: Context, request: FillRequest) {
  private val asked = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) request.inlineSuggestionsRequest else null
  private var used = 0

  fun next(title: String, detail: String): InlinePresentation? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) make(title, detail) else null

  @SuppressLint("RestrictedApi")
  @RequiresApi(Build.VERSION_CODES.R)
  private fun make(title: String, detail: String): InlinePresentation? {
    val asked = asked ?: return null
    val specs = asked.inlinePresentationSpecs
    if (used >= asked.maxSuggestionCount || specs.isEmpty()) return null
    val spec = specs[minOf(used, specs.size - 1)]
    if (UiVersions.INLINE_UI_VERSION_1 !in UiVersions.getVersions(spec.style)) return null
    used++
    val about = PendingIntent.getActivity(context, 0, context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent(), PendingIntent.FLAG_IMMUTABLE)
    val icon = Icon.createWithResource(context, context.applicationInfo.icon).setTintBlendMode(BlendMode.DST)
    val ui = InlineSuggestionUi.newContentBuilder(about).setTitle(title).setStartIcon(icon).setContentDescription("$title, Glife").apply { if (detail.isNotEmpty() && detail != title) setSubtitle(detail) }
    return InlinePresentation(ui.build().slice, spec, false)
  }
}
