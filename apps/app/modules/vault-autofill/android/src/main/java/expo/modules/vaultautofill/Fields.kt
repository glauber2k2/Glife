package expo.modules.vaultautofill

/** Um campo da tela, sem o que está escrito nele (`value` só existe ao salvar). */
data class FieldNode<T>(
  val id: T,
  val hints: List<String> = emptyList(),
  /** atributos HTML em minúsculas */
  val html: Map<String, String> = emptyMap(),
  /** nome, rótulo e dica do campo */
  val names: String = "",
  val kind: Kind = Kind.TEXT,
  val site: String? = null,
  val focused: Boolean = false,
  val maxLength: Int? = null,
  val value: String? = null,
) {
  /** `HIDDEN`: o teclado esconde o que se digita. `EMAIL`: teclado de e-mail. */
  enum class Kind { TEXT, EMAIL, HIDDEN }
}

data class LoginFields<T>(val user: FieldNode<T>?, val passwords: List<FieldNode<T>>, /** cadastro ou troca: senha que ainda não existe */ val fresh: List<FieldNode<T>>, /** o próprio campo diz que é de login */ val certain: Boolean) {
  val all get() = listOfNotNull(user) + passwords + fresh
}

private val PASSWORD = Regex("password|passwd|\\bpwd|senha")
private val USER = Regex("user|usu[aá]rio|e-?mail|login|\\bcpf|cnpj|\\bconta\\b|celular|telefone|phone")
private val LOGIN = Regex("user_?-?name|usu[aá]rio|login|\\bcpf")
/** Códigos, cartões e buscas não são login. */
private val OTHER = Regex("one-time|otp|\\btoken|2fa|c[oó]digo|\\bcode|cvv|cvc|cc-|creditcard|credit_card|cart[aã]o|search|buscar?\\b|pesquis|captcha")
private val NEW = Regex("new-?_?password|nova-?_? ?senha|cri(e|ar)[^|]{0,14}senha")
private val AGAIN = Regex("confirm|repita|repeat|retype|again")
private val CURRENT = Regex("current|atual|antiga|old")

/** Acha usuário e senha só entre os campos do mesmo endereço do campo tocado: uma página dentro de outra não recebe nada. */
fun <T> findLogin(nodes: List<FieldNode<T>>): LoginFields<T>? {
  val site = (nodes.find { it.focused } ?: nodes.find(::isPassword) ?: nodes.find(::isUser))?.site
  val here = nodes.filter { it.site == site }
  val secrets = here.filter(::isPassword)
  val first = secrets.firstOrNull()
  val user = here.filter { isUser(it) }.let { found -> found.lastOrNull { first != null && here.indexOf(it) < here.indexOf(first) } ?: found.firstOrNull() }
    ?: first?.let { p -> here.take(here.indexOf(p)).lastOrNull { !isOther(it) && !isPassword(it) } }
  if (user == null && secrets.isEmpty()) return null
  val declared = secrets.filter { NEW.containsMatchIn(signs(it)) && !CURRENT.containsMatchIn(it.html["autocomplete"].orEmpty()) }
  val current = secrets.filter { CURRENT.containsMatchIn(signs(it)) }
  val fresh = when {
    // "Confirme sua senha" sozinho pede a que já existe; ao lado de outra, as duas são a mesma senha nova.
    secrets.size == 2 && current.isEmpty() && (declared.isNotEmpty() || secrets.any { AGAIN.containsMatchIn(signs(it)) }) -> secrets
    secrets.size > 2 -> secrets - (current.ifEmpty { secrets.take(1) }).toSet()
    else -> declared - current.toSet()
  }
  return LoginFields(user, secrets - fresh.toSet(), fresh, secrets.isNotEmpty() || (user != null && isLogin(user)))
}

private fun <T> signs(n: FieldNode<T>) = (n.hints + listOf(n.html["autocomplete"].orEmpty(), n.names)).joinToString("|").lowercase()
private fun <T> isOther(n: FieldNode<T>) = OTHER.containsMatchIn(signs(n)) || n.html["type"] in setOf("search", "checkbox", "radio", "submit", "button", "hidden")
private fun <T> isPassword(n: FieldNode<T>) = !isOther(n) && (n.kind == FieldNode.Kind.HIDDEN || n.html["type"] == "password" || n.html["autocomplete"].orEmpty().contains("password") || (n.html["type"] == null && PASSWORD.containsMatchIn(signs(n))))
private fun <T> isUser(n: FieldNode<T>) = !isOther(n) && !isPassword(n) && (n.kind == FieldNode.Kind.EMAIL || n.html["type"] == "email" || USER.containsMatchIn(signs(n)))
private fun <T> isLogin(n: FieldNode<T>) = LOGIN.containsMatchIn(signs(n)) || n.html["autocomplete"].orEmpty().contains("username")

/** O que foi digitado, olhando todas as telas do mesmo login (usuário numa, senha na outra). */
data class Typed(val username: String, val password: String, val site: String?)

fun <T> readTyped(screens: List<List<FieldNode<T>>>): Typed? {
  val found = screens.mapNotNull(::findLogin)
  val last = found.lastOrNull { f -> (f.fresh + f.passwords).any { !it.value.isNullOrEmpty() } } ?: return null
  val field = last.fresh.firstOrNull { !it.value.isNullOrEmpty() } ?: last.passwords.first { !it.value.isNullOrEmpty() }
  val site = field.site
  val user = found.filter { it.all.firstOrNull()?.site == site }.mapNotNull { it.user?.value?.trim() }.lastOrNull { it.isNotEmpty() }
  return Typed(user.orEmpty(), field.value!!, site)
}
