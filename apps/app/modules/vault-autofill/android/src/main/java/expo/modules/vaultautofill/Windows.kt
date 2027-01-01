package expo.modules.vaultautofill

import android.content.Intent
import android.os.Build
import android.view.autofill.AutofillManager
import androidx.credentials.CreatePasswordRequest
import androidx.credentials.CreatePasswordResponse
import androidx.credentials.GetCredentialResponse
import androidx.credentials.PasswordCredential
import androidx.credentials.provider.PendingIntentHandler
import java.time.Instant

private fun now() = FillStore.iso(Instant.now())

/** Janela que termina entregando uma conta a quem pediu. */
abstract class DeliverWindow : VaultWindow() {
  private val credential get() = intent.getBooleanExtra("credential", false)
  /** Conferido agora, e não quando a sugestão foi feita. */
  protected val target: Target? by lazy {
    if (!credential) intent.place(this)
    else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) PendingIntentHandler.retrieveProviderGetCredentialRequest(intent)?.let { callerTarget(this, it.callingAppInfo) } else null
  }

  /** A ligação nova é gravada antes; a conta é entregue mesmo que isso falhe. */
  protected fun deliver(vault: OpenVault, item: Opened, place: Target) {
    if (vault.writable) runCatching { vault.save(item, Content.link(item.content, place)) }
    hand(item.username, item.password)
  }

  protected fun hand(username: String, password: String) {
    val result = Intent()
    if (credential) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) PendingIntentHandler.setGetCredentialResponse(result, GetCredentialResponse(PasswordCredential(username, password)))
    } else result.putExtra(AutofillManager.EXTRA_AUTHENTICATION_RESULT, intent.dataset(this, username, password) ?: return finish())
    setResult(RESULT_OK, result)
    finish()
  }

  /** Primeira vez desta conta neste lugar: diz de onde ela é e onde vai parar. */
  protected fun confirm(vault: OpenVault, item: Opened, place: Target) = sheet {
    title("Usar esta conta aqui?")
    val from = item.entry.sites.firstOrNull() ?: item.entry.apps.firstOrNull()?.let(::packageOf)
    facts(*listOfNotNull("Conta" to listOf(item.entry.name, item.username).filter { it.isNotEmpty() }.joinToString(", "), from?.let { "Guardada para" to it }, "Você está em" to if (place is Target.App) "${place.label} (${place.pkg})" else placeOf(place)).toTypedArray())
    val site = place as? Target.Site
    val known = item.entry.sites.isNotEmpty() && site != null && findEntries(listOf(item.entry), site.copy(secure = true)).isEmpty()
    when {
      // No alerta, o botão em destaque é o de desistir.
      known -> {
        warning("Os endereços são diferentes. Se você não esperava por isso, pode ser um site falso.")
        return@sheet pair("Usar mesmo assim", { deliver(vault, item, place) }, "Cancelar") { finish() }
      }
      site != null && site.secure == null -> warning("O navegador não informou se a página é segura. Confira o endereço antes de continuar.")
      else -> caption("Da próxima vez, ela já aparece como sugestão aqui.", 12)
    }
    pair("Cancelar", { finish() }, "Usar aqui") { deliver(vault, item, place) }
  }
}

/** Entre o toque na sugestão e o preenchimento: só a digital. */
class FillActivity : DeliverWindow() {
  override fun start() {
    val place = target ?: return finish()
    val id = intent.getStringExtra("item") ?: return finish()
    val entry = Fill.store(this).entries().find { it.id == id }
    unlock("Preencher com o Glife", listOfNotNull(entry?.name, entry?.username).filter { it.isNotEmpty() }.joinToString(", ").ifEmpty { placeOf(place) }) { vault ->
      val item = vault.find(id) ?: return@unlock problem("Esta conta não está mais aqui", "Ela foi excluída ou mudou em outro aparelho. Abra o Glife para atualizar.")
      // A sugestão mostra o que o índice sabia; quem decide é o item, aberto agora.
      if (findEntries(listOf(item.entry), place).singleOrNull()?.sure == true) deliver(vault, item, place) else confirm(vault, item, place)
    }
  }
}

/** Busca no cofre: para preencher o campo de onde veio, ou, pelo painel rápido, para copiar. */
class PickActivity : DeliverWindow() {
  override fun start() {
    val asked = intent.hasExtra("pkg") || intent.getBooleanExtra("credential", false)
    val place = if (asked) target ?: return finish() else null
    val unsafe = (place as? Target.Site)?.secure == false
    unlock("Abrir o cofre", if (place == null || unsafe) "Para buscar e copiar uma senha" else "Para buscar uma conta") { vault ->
      val items = vault.logins().sortedWith(compareBy<Opened> { place == null || !looksLike(it.entry, place) }.thenBy { !it.content.optBoolean("favorite") }.thenBy { plain(it.entry.name) })
      sheet {
        title("Senhas")
        if (place != null) caption("Você está em ${placeOf(place)}")
        if (unsafe) warning("Esta página não é segura: o que se digita nela pode ser lido no caminho. Aqui o Glife só deixa copiar.")
        if (items.isEmpty()) return@sheet caption("Nenhuma conta no cofre ainda.")
        val field = input("Nome, site ou e-mail", true) { }
        val list = group()
        fun fill(query: String) {
          list.removeAllViews()
          val found = items.filter { matchesSearch(it.entry, query) }
          for (item in found.take(SHOWN)) {
            val name = item.entry.name.ifEmpty { "Sem nome" }
            val detail = item.username.ifEmpty { item.entry.sites.firstOrNull() ?: "Sem usuário" }
            if (place == null || unsafe) row(list, name, detail, listOfNotNull(
              Sheet.Act(R.drawable.vault_user, "Copiar usuário de $name") { copy("Usuário copiado", item.username) }.takeIf { item.username.isNotEmpty() },
              Sheet.Act(R.drawable.vault_copy, "Copiar senha de $name") { copy("Senha copiada. Some em 60 segundos", item.password) },
            )) else row(list, name, detail) { if (findEntries(listOf(item.entry), place).singleOrNull()?.sure == true) deliver(vault, item, place) else confirm(vault, item, place) }
          }
          val text = if (found.isEmpty()) "Nada com esse nome." else if (found.size > SHOWN) "Mais ${found.size - SHOWN}. Continue digitando para achar." else return
          note(list, text)
        }
        field.addTextChangedListener(object : android.text.TextWatcher {
          override fun afterTextChanged(s: android.text.Editable) = fill(s.toString())
          override fun beforeTextChanged(s: CharSequence, a: Int, b: Int, c: Int) = Unit
          override fun onTextChanged(s: CharSequence, a: Int, b: Int, c: Int) = Unit
        })
        fill("")
      }
    }
  }

  private fun copy(said: String, text: String) {
    Clip.copy(this, text)
    say(said)
  }

  private companion object {
    const val SHOWN = 40
  }
}

/** Senha nova num cadastro: entra no cofre antes de ir para o campo. */
class CreateActivity : DeliverWindow() {
  override fun start() {
    val place = target ?: return finish()
    val length = Generator.length(intent.getIntExtra("limit", 0).takeIf { it > 0 })
    var symbols = true
    var password = Generator.password(length, symbols)
    var username = ""
    fun ask() = sheet {
      title("Senha nova para ${nameFor(place)}")
      var shown: android.widget.TextView? = null
      fun again() {
        password = Generator.password(length, symbols)
        shown?.text = password
      }
      shown = secret(password, ::again)
      // Há sites que recusam símbolos.
      link({ if (symbols) "Sem símbolos" else "Com símbolos" }) {
        symbols = !symbols
        again()
      }
      input("Usuário ou e-mail", false) { username = it.trim() }.apply {
        setText(username)
        setSelection(length())
      }
      caption("Ela entra no cofre antes de ir para o campo, para não se perder.", 12)
      pair("Agora não", { finish() }, "Guardar e usar") {
        unlock("Guardar no cofre", "Senha nova para ${placeOf(place)}", { if (it != null) say(it) }) { vault ->
          vault.save(null, Content.login(place, username, password, now()))
          intent.putExtra("new", true)
          say("Guardada no cofre")
          hand(username, password)
        }
      }
    }
    ask()
  }
}

/** Depois de um login novo: o Android já perguntou; aqui a digital confirma e a senha entra no cofre. */
class SaveActivity : VaultWindow() {
  private var done = false
  private var waiting = false

  override fun start() {
    val typing = (if (intent.getBooleanExtra("credential", false)) fromCredential() else PendingSave.take(intent.getIntExtra("typing", 0)))
      ?: return problem("A senha não foi guardada", "O Android fechou o Glife antes. Guarde pelo app, em Nova senha.")
    waiting = true
    confirm(typing)
  }

  private fun fromCredential(): PendingSave.Typing? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return null
    val request = PendingIntentHandler.retrieveProviderCreateCredentialRequest(intent) ?: return null
    val asked = request.callingRequest as? CreatePasswordRequest ?: return null
    return callerTarget(this, request.callingAppInfo)?.let { PendingSave.Typing(it, asked.id, asked.password) }
  }

  private fun confirm(t: PendingSave.Typing) {
    unlock("Guardar no cofre", listOf(placeOf(t.target), t.username).filter { it.isNotEmpty() }.joinToString(", "), { message ->
      // Desistir da digital não joga fora a senha sem perguntar.
      sheet {
        title("A senha ainda não foi guardada")
        caption(message ?: "Encoste a digital para ela entrar no cofre.")
        facts("Para" to placeOf(t.target), "Usuário" to t.username.ifEmpty { "Não informado" })
        pair("Descartar", { end(null) }, "Tentar de novo") { confirm(t) }
      }
    }) { vault -> decide(vault, t) }
  }

  private fun decide(vault: OpenVault, t: PendingSave.Typing) {
    val logins = vault.logins()
    val place = (t.target as? Target.Site)?.copy(secure = true) ?: t.target
    val near = findEntries(logins.map { it.entry }, place).map { hit -> logins.first { it.row.id == hit.entry.id } }
    val same = near.filter { it.username.equals(t.username, ignoreCase = true) }
    same.find { it.password == t.password }?.let { return end("Esta senha já está no cofre") }
    near.find { it.password == t.password && (it.username.isEmpty() || t.username.isEmpty()) }?.let {
      if (it.username.isEmpty() && t.username.isNotEmpty()) vault.save(it, Content.withUsername(it.content, t.username))
      return end("Esta senha já está no cofre")
    }
    val old = same.firstOrNull() ?: near.singleOrNull()?.takeIf { t.username.isEmpty() }
    when {
      old != null -> sheet {
        title("Trocar a senha guardada?")
        facts("Conta" to old.entry.name, "Usuário" to old.username.ifEmpty { "Não informado" })
        caption("A senha de agora é diferente. A anterior continua no histórico do item.", 12)
        pair("Guardar à parte", { create(vault, t, t.username) }, "Trocar") {
          vault.save(old, Content.link(Content.withPassword(old.content, t.password, now()), t.target))
          end("Senha trocada no cofre")
        }
      }
      t.username.isEmpty() -> sheet {
        var username = ""
        title("De quem é esta conta?")
        caption("O usuário não apareceu nesta tela. Com ele, fica mais fácil achar depois.")
        input("Usuário ou e-mail", false) { username = it.trim() }
        pair("Sem usuário", { create(vault, t, "") }, "Guardar") { create(vault, t, username) }
      }
      else -> create(vault, t, t.username)
    }
  }

  private fun create(vault: OpenVault, t: PendingSave.Typing, username: String) {
    vault.save(null, Content.login(t.target, username, t.password, now()))
    end("Guardada no cofre")
  }

  /** `said` null: descartada. */
  private fun end(said: String?) {
    done = true
    if (said != null) {
      say(said)
      if (intent.getBooleanExtra("credential", false) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) setResult(RESULT_OK, Intent().also { PendingIntentHandler.setCreateCredentialResponse(it, CreatePasswordResponse()) })
    }
    finish()
  }

  override fun onDestroy() {
    if (waiting && !done && !isChangingConfigurations) say("A senha não foi guardada no cofre")
    super.onDestroy()
  }
}
