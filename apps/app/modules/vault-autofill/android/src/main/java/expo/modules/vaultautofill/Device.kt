package expo.modules.vaultautofill

import android.app.assist.AssistStructure
import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.content.pm.PackageManager
import android.content.pm.SigningInfo
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import android.text.InputType
import android.view.View
import android.view.autofill.AutofillId
import org.json.JSONObject
import java.security.MessageDigest

// ---------- Quem está pedindo ----------

private fun sha256(bytes: ByteArray) = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

/** A assinatura atual primeiro; as anteriores valem porque o Android só troca uma pela outra com prova da dona. */
private fun certsOf(info: SigningInfo): Set<String> =
  (info.apkContentsSigners.orEmpty().toList() + if (info.hasMultipleSigners()) emptyList() else info.signingCertificateHistory.orEmpty().toList()).mapTo(LinkedHashSet()) { sha256(it.toByteArray()) }

fun appTarget(context: Context, pkg: String): Target.App? = runCatching {
  val pm = context.packageManager
  val info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES)
  Target.App(pkg, certsOf(info.signingInfo!!), info.applicationInfo?.loadLabel(pm)?.toString() ?: pkg)
}.getOrNull()?.takeIf { it.certs.isNotEmpty() }

object Browsers {
  @Volatile private var list: Map<String, Set<String>>? = null
  fun json(context: Context) = context.resources.openRawResource(R.raw.vault_browsers).use { it.readBytes().decodeToString() }

  private fun known(context: Context) = list ?: JSONObject(json(context)).getJSONArray("apps").let { apps ->
    (0 until apps.length()).associate { i ->
      val info = apps.getJSONObject(i).getJSONObject("info")
      val certs = info.getJSONArray("signatures")
      info.getString("package_name") to (0 until certs.length()).mapTo(HashSet()) { certs.getJSONObject(it).getString("cert_fingerprint_sha256").replace(":", "").lowercase() }
    }
  }.also { list = it }

  fun named(context: Context, pkg: String) = pkg in known(context)
  /** Só o navegador de verdade (pacote e assinatura) pode dizer em que site está. */
  fun trusts(context: Context, app: Target.App) = known(context)[app.pkg]?.any { it in app.certs } == true
}

/** `site`: "https://host" ou só "host", como o navegador informou. null: não dá para saber com segurança. */
fun resolveTarget(context: Context, pkg: String, site: String?): Target? {
  val app = appTarget(context, pkg) ?: return null
  if (Browsers.trusts(context, app)) {
    if (site == null) return null
    return Target.Site(site.substringAfter("://"), if ("://" in site) site.startsWith("https://") else null)
  }
  // Diz ser um navegador conhecido com outra assinatura.
  return if (Browsers.named(context, pkg)) null else app
}

// ---------- Campos da tela ----------

/** Lê a descrição dos campos. O que está escrito neles só é lido com `values`, ao salvar. */
fun readScreen(structure: AssistStructure, values: Boolean): List<FieldNode<AutofillId>> {
  val found = ArrayList<FieldNode<AutofillId>>()
  fun visit(n: AssistStructure.ViewNode, parentSite: String?) {
    val site = n.webDomain?.takeIf { it.isNotEmpty() }?.let { host -> n.webScheme?.let { "$it://$host" } ?: host } ?: parentSite
    val id = n.autofillId
    val editable = n.autofillType == View.AUTOFILL_TYPE_TEXT || n.className == "android.widget.EditText"
    if (id != null && editable && n.visibility == View.VISIBLE) {
      val html = n.htmlInfo?.attributes.orEmpty().filter { it.first != null }.associate { it.first.lowercase() to it.second.orEmpty().lowercase() }
      val type = n.inputType and InputType.TYPE_MASK_CLASS
      val variation = n.inputType and InputType.TYPE_MASK_VARIATION
      val hidden = (type == InputType.TYPE_CLASS_TEXT && (variation == InputType.TYPE_TEXT_VARIATION_PASSWORD || variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD)) ||
        (type == InputType.TYPE_CLASS_NUMBER && variation == InputType.TYPE_NUMBER_VARIATION_PASSWORD)
      val email = type == InputType.TYPE_CLASS_TEXT && (variation == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS || variation == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS)
      found += FieldNode(
        id, n.autofillHints.orEmpty().toList(), html,
        listOf(n.idEntry, n.hint, n.contentDescription, html["name"], html["id"], html["placeholder"], html["aria-label"], html["label"]).filterNot { it.isNullOrEmpty() }.joinToString("|").lowercase(),
        if (hidden) FieldNode.Kind.HIDDEN else if (email) FieldNode.Kind.EMAIL else FieldNode.Kind.TEXT,
        site, n.isFocused, html["maxlength"]?.toIntOrNull() ?: n.maxTextLength.takeIf { it > 0 },
        if (values) n.autofillValue?.takeIf { it.isText }?.textValue?.toString() else null,
      )
    }
    for (i in 0 until n.childCount) visit(n.getChildAt(i), site)
  }
  for (i in 0 until structure.windowNodeCount) visit(structure.getWindowNodeAt(i).rootViewNode, null)
  return found
}

// ---------- Copiar ----------

/** Some sozinho: marcado como sensível e limpo depois de um minuto. */
object Clip {
  private const val LIFE = 60_000L
  private val main = Handler(Looper.getMainLooper())
  private var task: Runnable? = null

  fun copy(context: Context, text: String) {
    val board = context.applicationContext.getSystemService(ClipboardManager::class.java)
    val clip = ClipData.newPlainText("", text)
    val flag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) ClipDescription.EXTRA_IS_SENSITIVE else "android.content.extra.IS_SENSITIVE"
    clip.description.extras = PersistableBundle().apply { putBoolean(flag, true) }
    board.setPrimaryClip(clip)
    task?.let(main::removeCallbacks)
    task = Runnable {
      // Com o Glife fora da tela não dá para ler: na dúvida, limpa.
      val now = runCatching { board.primaryClip?.getItemAt(0)?.text?.toString() }.getOrNull()
      if (now == null || now == text) board.clearPrimaryClip()
    }.also { main.postDelayed(it, LIFE) }
  }
}
