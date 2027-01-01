package expo.modules.vaultautofill

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.util.Base64

class SealTest {
  private val v = JSONObject(javaClass.classLoader!!.getResource("vectors.json")!!.readText())
  private val key = Base64.getDecoder().decode(v.getString("key"))
  private val ids = v.getJSONObject("ids").let { ItemIds(it.getString("vaultId"), it.getString("itemId"), it.getString("versionId")) }

  @Test fun abreOVetorDoDominio() {
    val want = v.getJSONObject("content")
    val got = Seal.openItem(key, ids, v.getString("sealed"))
    assertEquals(want.keys().asSequence().toSet(), got.keys().asSequence().toSet())
    for (k in want.keys()) assertEquals(k, want.get(k).toString(), got.get(k).toString())
  }

  @Test fun idaEVoltaEscondeOTamanho() {
    val a = Seal.sealItem(key, ids, JSONObject().put("password", "a"))
    val b = Seal.sealItem(key, ids, JSONObject().put("password", "b".repeat(200)))
    assertEquals(a.length, b.length)
    assertNotEquals(a, Seal.sealItem(key, ids, JSONObject().put("password", "a")))
    assertEquals("a", Seal.openItem(key, ids, a).getString("password"))
  }

  @Test fun linhaTrocadaOuAlteradaNaoAbre() {
    val sealed = v.getString("sealed")
    val raw = Base64.getDecoder().decode(sealed).also { it[40] = (it[40].toInt() xor 1).toByte() }
    for ((k, i, s) in listOf(
      Triple(key, ids.copy(itemId = "outro"), sealed), Triple(key, ids.copy(versionId = "outra"), sealed), Triple(ByteArray(32), ids, sealed),
      Triple(key, ids, Base64.getEncoder().encodeToString(raw)), Triple(key, ids, ""), Triple(key, ids, "???"),
    )) assertThrows(VaultOpenException::class.java) { Seal.openItem(k, i, s) }
  }
}
