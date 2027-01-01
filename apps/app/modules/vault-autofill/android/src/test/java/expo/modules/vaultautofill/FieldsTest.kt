package expo.modules.vaultautofill

import expo.modules.vaultautofill.FieldNode.Kind.*
import org.junit.Assert.*
import org.junit.Test

class FieldsTest {
  private fun f(id: String, names: String = "", kind: FieldNode.Kind = TEXT, type: String? = null, auto: String? = null, hints: List<String> = emptyList(), site: String? = null, focused: Boolean = false, value: String? = null) =
    FieldNode(id, hints, listOfNotNull(type?.let { "type" to it }, auto?.let { "autocomplete" to it }).toMap(), names, kind, site, focused, null, value)
  private fun read(vararg n: FieldNode<String>) = findLogin(n.toList())?.let { Triple(it.user?.id, it.passwords.map { p -> p.id }, it.fresh.map { p -> p.id }) }

  @Test fun loginComum() {
    assertEquals(Triple("u", listOf("p"), emptyList<String>()), read(f("u", hints = listOf("username")), f("p", kind = HIDDEN)))
    assertEquals(Triple("u", listOf("p"), emptyList<String>()), read(f("u", "Seu CPF"), f("p", "Senha")))
    assertEquals("sem nome nenhum, vale o campo antes da senha", Triple("u", listOf("p"), emptyList<String>()), read(f("x", "Buscar"), f("u"), f("p", kind = HIDDEN)))
    assertEquals("senha à mostra no site", listOf("p"), read(f("u", type = "email"), f("p", type = "text", auto = "current-password"))!!.second)
  }

  @Test fun soUsuario() {
    assertTrue(findLogin(listOf(f("u", type = "text", auto = "username")))!!.certain)
    assertFalse("e-mail solto pode ser só uma newsletter", findLogin(listOf(f("u", type = "email")))!!.certain)
  }

  @Test fun naoELogin() {
    assertNull(read(f("a", "Pesquisar conta"), f("b", "Nome do passageiro")))
    assertNull(read(f("a", "Código de segurança CVV", HIDDEN)))
    assertNull(read(f("a", "otp", HIDDEN), f("b", auto = "cc-csc", type = "password")))
  }

  @Test fun cadastroETroca() {
    assertEquals(listOf("p"), read(f("u", "e-mail"), f("p", type = "password", auto = "new-password"))!!.third)
    assertEquals(listOf("p"), read(f("u", "e-mail"), f("p", "Crie uma senha", HIDDEN))!!.third)
    assertEquals(listOf("p", "c"), read(f("p", "Senha", HIDDEN), f("c", "Confirmar senha", HIDDEN))!!.third)
    assertEquals(Triple(null, listOf("a"), listOf("n", "c")), read(f("a", "Senha atual", HIDDEN), f("n", "Nova senha", HIDDEN), f("c", "Repita", HIDDEN)))
    assertEquals(Triple(null, listOf("a"), listOf("n")), read(f("a", "Senha atual", HIDDEN), f("n", "Nova senha", HIDDEN)))
    assertEquals("só confirmar: é a que já existe", listOf("p"), read(f("p", "Confirme sua senha", HIDDEN))!!.second)
  }

  @Test fun paginaDentroDeOutraNaoRecebe() {
    assertEquals(Triple("u", emptyList<String>(), emptyList<String>()), read(f("u", type = "email", site = "golpe.com", focused = true), f("p", type = "password", site = "banco.com")))
    assertEquals(Triple(null, listOf("p"), emptyList<String>()), read(f("u", type = "email", site = "golpe.com"), f("p", type = "password", site = "banco.com", focused = true)))
  }

  @Test fun salvarEmDuasTelas() {
    val first = listOf(f("u", auto = "username", type = "text", site = "ex.com", value = " ana "))
    val second = listOf(f("p", type = "password", site = "ex.com", value = "segredo 1"))
    assertEquals(Typed("ana", "segredo 1", "ex.com"), readTyped(listOf(first, second)))
    assertEquals("usuário de outro site não entra", Typed("", "x", "b.com"), readTyped(listOf(first, listOf(f("p", type = "password", site = "b.com", value = "x")))))
    assertNull(readTyped(listOf(first)))
    assertEquals("troca: vale a nova", "nova1", readTyped(listOf(listOf(f("a", "Senha atual", HIDDEN, value = "velha"), f("n", "Nova senha", HIDDEN, value = "nova1"))))!!.password)
  }
}
