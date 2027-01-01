package expo.modules.vaultautofill

import org.junit.Assert.*
import org.junit.Test

class MatchTest {
  private fun entry(id: String, site: String? = null, app: String? = null, user: String = "") = Entry(id, id, user, listOfNotNull(site), listOfNotNull(app))
  private fun ids(target: Target, vararg e: Entry) = findEntries(e.toList(), target).map { it.entry.id }
  private fun site(host: String, secure: Boolean? = true) = Target.Site(host, secure)

  @Test fun siteParecidoNaoRecebe() {
    val bank = entry("banco", "banco.com.br")
    for (bad in listOf("banco.com.br.golpe.com", "xbanco.com.br", "banco.com", "com.br", "outro.com.br", "banco-com.br", "bаnco.com.br")) assertEquals(bad, emptyList<String>(), ids(site(bad), bank))
    for (good in listOf("banco.com.br", "www.banco.com.br", "login.banco.com.br", "BANCO.com.br.")) assertEquals(good, listOf("banco"), ids(site(good), bank))
  }

  @Test fun hospedagemCompartilhadaNaoEOMesmoDono() {
    assertEquals(emptyList<String>(), ids(site("golpe.github.io"), entry("a", "eu.github.io")))
    assertEquals(emptyList<String>(), ids(site("192.168.0.2"), entry("a", "192.168.0.1")))
    assertEquals(listOf("a"), ids(site("192.168.0.1"), entry("a", "192.168.0.1")))
  }

  @Test fun oEnderecoExatoVemPrimeiro() = assertEquals(listOf("b", "a"), ids(site("loja.ex.com"), entry("a", "ex.com"), entry("b", "loja.ex.com")))

  @Test fun httpNaoRecebeEDesconhecidoConfirma() {
    val e = entry("a", "ex.com")
    assertEquals(emptyList<String>(), ids(site("ex.com", false), e))
    assertFalse(findEntries(listOf(e), site("ex.com", null)).single().sure)
    assertTrue(findEntries(listOf(e), site("ex.com")).single().sure)
  }

  @Test fun appSoPelaAssinatura() {
    val app = Target.App("com.banco", setOf("aa", "bb"), "Banco")
    assertTrue(findEntries(listOf(entry("a", app = "com.banco#bb")), app).single().sure)
    assertEquals(emptyList<Hit>(), findEntries(listOf(entry("a", app = "com.banco#cc")), app))
    assertFalse(findEntries(listOf(entry("a", app = "com.banco")), app).single().sure)
    assertEquals(emptyList<Hit>(), findEntries(listOf(entry("a", app = "com.banco2#aa"), entry("b", "banco.com")), app))
  }

  @Test fun nomes() {
    assertEquals("Minhaloja", nameFor(site("www.minhaloja.com.br")))
    assertEquals("Exemplo", nameFor(site("conta.exemplo.com")))
    assertEquals("10.0.0.1", nameFor(site("10.0.0.1")))
    assertEquals("localhost", nameFor(site("localhost")))
  }

  @Test fun prefixoDoUsuario() {
    val p = Regex(prefixPattern("Ana.b+1@ex.com"), RegexOption.IGNORE_CASE)
    for (ok in listOf("", "a", "ana.", "ANA.B+1@ex.com")) assertTrue(ok, p.matches(ok))
    for (no in listOf("b", "anax", "ana.b+1@ex.com.br")) assertFalse(no, p.matches(no))
    assertTrue(Regex(prefixPattern("a".repeat(500))).matches("a".repeat(500)))
  }

  @Test fun busca() {
    val e = Entry("a", "Café São João", "eu@ex.com", listOf("cafe.com"), emptyList())
    for (q in listOf("", "cafe", "SAO jo", "eu@", "cafe.com")) assertTrue(q, matchesSearch(e, q))
    assertFalse(matchesSearch(e, "banco"))
    assertTrue(looksLike(e, Target.App("x", setOf("a"), "Café Mobile")))
    assertFalse(looksLike(e, Target.App("x", setOf("a"), "Banco")))
  }
}
