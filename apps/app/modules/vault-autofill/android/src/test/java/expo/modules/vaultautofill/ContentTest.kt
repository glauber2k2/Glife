package expo.modules.vaultautofill

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class ContentTest {
  private val app = Target.App("com.banco", setOf("aa"), "Banco Aurora")
  private val now = "2027-01-01T12:00:00.000Z"

  @Test fun contaNovaTemTodosOsCampos() {
    val c = Content.login(app, "eu", "s", now)
    assertEquals(setOf("kind", "name", "username", "password", "sites", "apps", "notes", "favorite", "passwordChangedAt"), c.keys().asSequence().toSet())
    assertEquals(listOf("com.banco#aa"), Content.strings(c, "apps"))
    assertEquals(listOf("ex.com"), Content.strings(Content.login(Target.Site("www.ex.com", true), "", "s", now), "sites"))
  }

  @Test fun mudancasNaoMexemNoOriginalNemNoResto() {
    val old = JSONObject().put("password", "1").put("notes", "fica").put("passwordChangedAt", "antes").put("apps", JSONArray(listOf("com.banco", "com.outro")))
    val new = Content.withPassword(old, "2", now)
    assertEquals("1antes", old.getString("password") + old.getString("passwordChangedAt"))
    assertEquals("2${now}fica", new.getString("password") + new.getString("passwordChangedAt") + new.getString("notes"))
    assertSame(old, Content.withPassword(old, "1", now))
    val linked = Content.link(old, app)
    assertEquals(listOf("com.outro", "com.banco#aa"), Content.strings(linked, "apps"))
    assertSame(linked, Content.link(linked, app))
  }

  @Test fun cheioNaoPassaDoLimite() {
    val full = JSONObject().put("sites", JSONArray(List(20) { "s$it.com" }))
    assertSame(full, Content.link(full, Target.Site("novo.com", true)))
  }

  @Test fun gerador() {
    repeat(300) {
      val p = Generator.password(20, true)
      assertEquals(20, p.length)
      for (g in listOf(Generator.LOWER, Generator.UPPER, Generator.DIGITS, Generator.SYMBOLS)) assertTrue(p.any { it in g })
      assertTrue(Generator.password(8, false).all { it.isLetterOrDigit() })
    }
    assertEquals(listOf(20, 12, 20, 20), listOf(null, 12, 4, 64).map(Generator::length))
  }
}
