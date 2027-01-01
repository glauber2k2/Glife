package expo.modules.vaultautofill

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.time.Instant

class FillStoreTest {
  @get:Rule val folder = TemporaryFolder()
  private var unlocked = true
  private val cipher = object : IndexCipher {
    private fun flip(b: ByteArray) = b.map { (it.toInt() xor 90).toByte() }.toByteArray()
    override fun seal(plain: ByteArray) = flip(plain)
    override fun open(sealed: ByteArray) = if (unlocked) flip(sealed) else error("bloqueado")
  }
  private val store by lazy { FillStore(folder.root, cipher) }
  private val t = { n: Int -> "2027-01-01T12:00:0$n.000Z" }
  private fun mirror(vararg rows: Row, vault: String = "cofre") = JSONObject().put("vaultId", vault).put("writable", true)
    .put("items", JSONArray(rows.map { JSONObject().put("id", it.id).put("version", it.version).put("createdAt", it.createdAt).put("sealed", it.sealed) })).toString()
  private fun index(vararg names: Pair<String, String>) = JSONArray(names.map { JSONObject().put("id", it.first).put("name", it.second).put("username", "").put("sites", JSONArray()).put("apps", JSONArray()) }).toString()
  private fun entry(id: String, name: String) = Entry(id, name, "eu", listOf("ex.com"), emptyList())

  @Test fun vazio() {
    assertNull(store.vaultId())
    assertEquals(emptyList<Row>(), store.rows())
    assertEquals(emptyList<Entry>(), store.entries())
    assertFalse(store.writable())
  }

  @Test fun filaPorCimaDoEspelhoAteConfirmar() {
    store.publishMirror(mirror(Row("a", "v1", t(1), "velho"), Row("b", "v9", t(9), "b")))
    store.publishIndex(index("a" to "Antes", "b" to "B", "sumiu" to "Excluída"))
    store.enqueue("cofre", Row("a", "v2", t(2), "novo"), entry("a", "Depois"))
    store.enqueue("cofre", Row("b", "v0", t(0), "atrasado"), entry("b", "B"))
    store.enqueue("cofre", Row("c", "v3", t(3), "c"), entry("c", "C"))
    val again = FillStore(folder.root, cipher)
    assertEquals(listOf("novo", "b", "c"), again.rows().map { it.sealed })
    assertEquals(listOf("Depois", "B", "C"), again.entries().map { it.name })
    assertEquals(listOf("v0", "v2", "v3"), again.queued().map { it.getString("version") })
    again.publishMirror(mirror(Row("a", "v2", t(2), "novo"), Row("b", "v9", t(9), "b"), Row("c", "v3", t(3), "c")))
    again.ack(setOf("v2", "v3", "v0"))
    again.ack(setOf("v2"))
    assertEquals(0, again.queued().size)
    assertEquals(listOf("Depois", "B", "C"), again.entries().map { it.name })
  }

  @Test fun sairNaoApagaAFila() {
    store.publishMirror(mirror())
    store.enqueue("cofre", Row("c", "v3", t(3), "c"), entry("c", "C"))
    store.wipe()
    assertEquals(emptyList<Row>(), store.rows())
    assertEquals("v3", store.queued().single().getString("version"))
    store.publishMirror(mirror(vault = "outro"))
    assertEquals("de outro cofre não aparece", emptyList<Row>(), store.rows())
  }

  @Test fun aparelhoBloqueadoNaoMostraContas() {
    store.publishMirror(mirror(Row("a", "v1", t(1), "x")))
    store.publishIndex(index("a" to "A"))
    unlocked = false
    assertEquals(emptyList<Entry>(), store.entries())
    assertEquals(1, store.rows().size)
  }

  @Test fun gravacaoInterrompidaNaoEstraga() {
    store.publishMirror(mirror(Row("a", "v1", t(1), "x")))
    File(folder.root, "espelho.novo").writeText("{\"vaul")
    File(folder.root, "fila").mkdirs()
    File(folder.root, "fila/v7.novo").writeText("{")
    assertEquals(1, store.rows().size)
    assertEquals(0, store.queued().size)
    assertThrows(Exception::class.java) { store.publishMirror("nada") }
    assertEquals(1, store.rows().size)
  }

  @Test fun tempoSempreDepois() {
    val now = Instant.parse("2027-01-01T12:00:00Z")
    assertEquals("2027-01-01T12:00:00.000Z", FillStore.nextTime(null, now))
    assertEquals("2027-01-01T13:00:00.001Z", FillStore.nextTime("2027-01-01T13:00:00.000Z", now))
    assertEquals("2027-01-01T12:00:00.000Z", FillStore.nextTime("2026-01-01T13:00:00.000Z", now))
  }
}
