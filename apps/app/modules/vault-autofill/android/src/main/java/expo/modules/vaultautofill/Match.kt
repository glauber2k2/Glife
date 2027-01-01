package expo.modules.vaultautofill

import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

/** Onde a senha vai ser usada, já conferido: um site mostrado por navegador conhecido, ou um app pela assinatura. */
sealed interface Target {
  /** `secure`: null quando o navegador não diz se a página é https */
  data class Site(val host: String, val secure: Boolean?) : Target

  /** `certs`: SHA-256 (hex) das assinaturas atuais e anteriores do app */
  data class App(val pkg: String, val certs: Set<String>, val label: String) : Target
}

/** O que o índice sabe de uma conta. Nunca a senha. */
data class Entry(val id: String, val name: String, val username: String, val sites: List<String>, val apps: List<String>)

/** `sure`: dá para preencher sem perguntar. Um pacote sem assinatura conhecida é só um palpite. */
data class Hit(val entry: Entry, val sure: Boolean)

fun cleanHost(text: String): String = text.trim().lowercase().trimEnd('.').removePrefix("www.")

/** `login.banco.com.br` → `banco.com.br`. null: não há dono (endereço de rede, `com.br`). */
fun ownedDomain(host: String): String? = "https://$host/".toHttpUrlOrNull()?.topPrivateDomain()

fun packageOf(app: String): String = app.substringBefore('#')

/** Como o app fica guardado no item: pacote e a assinatura que ele tinha. */
fun appLink(app: Target.App): String = "${app.pkg}#${app.certs.first()}"

/** 2: o mesmo endereço; 1: o mesmo dono; 0: outro lugar. */
private fun siteRank(site: String, host: String): Int {
  val saved = cleanHost(site)
  if (saved == host) return 2
  val domain = ownedDomain(host) ?: return 0
  return if (ownedDomain(saved) == domain) 1 else 0
}

fun findEntries(entries: List<Entry>, target: Target): List<Hit> = when (target) {
  is Target.Site -> {
    val host = cleanHost(target.host)
    if (target.secure == false) emptyList()
    else entries.map { e -> e to (e.sites.maxOfOrNull { siteRank(it, host) } ?: 0) }.filter { it.second > 0 }.sortedByDescending { it.second }.map { Hit(it.first, target.secure == true) }
  }
  is Target.App -> entries.mapNotNull { e ->
    val mine = e.apps.filter { packageOf(it) == target.pkg }
    when {
      mine.any { '#' in it && it.substringAfter('#') in target.certs } -> Hit(e, true)
      // Assinatura guardada diferente da de agora: pode ser um app se passando pelo outro.
      mine.any { '#' in it } -> null
      mine.isNotEmpty() -> Hit(e, false)
      else -> null
    }
  }.sortedByDescending { it.sure }
}

private val SHARED = setOf("com", "co", "org", "net", "gov", "edu", "ac")

/** Nome para uma conta nova: igual a `siteName` do domínio. */
fun nameFor(target: Target): String = when (target) {
  is Target.App -> target.label.take(200)
  is Target.Site -> {
    val host = cleanHost(target.host)
    val labels = host.split('.').dropLast(1).toMutableList()
    if (labels.size > 1 && labels.last() in SHARED) labels.removeAt(labels.size - 1)
    if (host.all { it.isDigit() || it == '.' } || labels.isEmpty()) host else labels.last().replaceFirstChar { it.uppercase() }
  }
}

fun placeOf(target: Target): String = when (target) {
  is Target.App -> target.label
  is Target.Site -> cleanHost(target.host)
}

/** Endereços parecidos com o do app pelo nome, para a busca começar perto. Só ordena: nada é preenchido por isto. */
fun looksLike(entry: Entry, target: Target): Boolean {
  val words = when (target) {
    is Target.App -> plain(target.label).split(Regex("[^a-z0-9]+"))
    is Target.Site -> listOf(plain(nameFor(target)))
  }.filter { it.length > 2 }
  val own = plain("${entry.name} ${entry.sites.joinToString(" ")}")
  return words.any { it in own }
}

fun plain(text: String): String = java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").lowercase()

fun matchesSearch(entry: Entry, query: String): Boolean {
  val all = plain("${entry.name} ${entry.username} ${entry.sites.joinToString(" ")}")
  return plain(query).split(Regex("\\s+")).all { it in all }
}

/** Deixa a sugestão à vista enquanto o que foi digitado ainda é o começo deste usuário. */
fun prefixPattern(username: String): String {
  val letters = username.codePoints().toArray().take(60).map { Regex.escape(String(Character.toChars(it))) }
  return letters.foldRight("") { letter, rest -> "(?:$letter$rest)?" }.let { if (username.codePointCount(0, username.length) > 60) "$it.*" else it }
}
