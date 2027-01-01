package expo.modules.vaultautofill

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

/** Cifra do índice: a chave fica no aparelho e só funciona com ele desbloqueado. */
interface IndexCipher {
  fun seal(plain: ByteArray): ByteArray
  fun open(sealed: ByteArray): ByteArray
}

/** A versão atual de um item, ainda cifrada pela chave do cofre. */
data class Row(val id: String, val version: String, val createdAt: String, val sealed: String)

/**
 * Arquivos do preenchimento, todos cifrados: o espelho (versão atual de cada item), o índice (sem senhas) e a fila do que nasceu fora do app.
 * O espelho e o índice são cópias que o app refaz; a fila é a única cópia até o app confirmar que gravou.
 */
class FillStore(private val dir: File, private val cipher: IndexCipher) {
  private val mirrorFile get() = File(dir, "espelho")
  private val indexFile get() = File(dir, "indice")
  private val queueDir get() = File(dir, "fila")

  private fun mirror(): JSONObject? = read(mirrorFile)?.let { runCatching { JSONObject(String(it)) }.getOrNull() }
  @Synchronized fun vaultId(): String? = mirror()?.optString("vaultId")?.ifEmpty { null }
  /** Cofre de formato mais novo que o app: só leitura. */
  @Synchronized fun writable(): Boolean = mirror()?.optBoolean("writable") == true

  @Synchronized fun publishMirror(json: String) {
    JSONObject(json).getJSONArray("items")
    write(mirrorFile, json.toByteArray())
  }

  @Synchronized fun publishIndex(json: String) {
    JSONArray(json)
    write(indexFile, cipher.seal(json.toByteArray()))
  }

  /** O que nasceu fora do app, do mais antigo ao mais novo. */
  @Synchronized fun queued(): List<JSONObject> = queueDir.listFiles { f -> !f.name.endsWith(TEMP) }.orEmpty()
    .mapNotNull { f -> read(f)?.let { runCatching { JSONObject(String(it)) }.getOrNull() } }.sortedBy { it.getString("createdAt") }

  private fun row(j: JSONObject) = Row(j.getString("id"), j.getString("version"), j.getString("createdAt"), j.getString("sealed"))

  /** Espelho com a fila por cima: a versão mais nova de cada item. */
  @Synchronized fun rows(): List<Row> {
    val mirror = mirror() ?: return emptyList()
    val found = LinkedHashMap<String, Row>()
    val items = mirror.getJSONArray("items")
    for (i in 0 until items.length()) row(items.getJSONObject(i)).let { found[it.id] = it }
    for (q in queued()) {
      if (q.getString("vaultId") != mirror.optString("vaultId")) continue
      val r = row(q)
      if ((found[r.id]?.createdAt ?: "") < r.createdAt) found[r.id] = r
    }
    return found.values.toList()
  }

  /** Contas do índice que ainda existem. Com o aparelho bloqueado a chave não abre: vazio. */
  @Synchronized fun entries(): List<Entry> {
    val found = index()
    for (q in queued()) runCatching { entryOf(JSONObject(String(cipher.open(bytes(q.getString("entry")))))) }.getOrNull()?.let { found[it.id] = it }
    val alive = rows().mapTo(HashSet()) { it.id }
    return found.values.filter { it.id in alive }
  }

  private fun index(): LinkedHashMap<String, Entry> {
    val found = LinkedHashMap<String, Entry>()
    val list = read(indexFile)?.let { runCatching { JSONArray(String(cipher.open(it))) }.getOrNull() } ?: return found
    for (i in 0 until list.length()) entryOf(list.getJSONObject(i)).let { found[it.id] = it }
    return found
  }

  /** Só volta depois de o arquivo estar no disco: a senha nova existe aqui antes de ir para o site. */
  @Synchronized fun enqueue(vaultId: String, row: Row, entry: Entry) {
    val json = JSONObject().put("vaultId", vaultId).put("id", row.id).put("version", row.version).put("createdAt", row.createdAt).put("sealed", row.sealed)
      .put("entry", text(cipher.seal(jsonOf(entry).toString().toByteArray())))
    write(File(queueDir, row.version), json.toString().toByteArray())
  }

  /** O app confirmou que estas versões estão no banco. O índice fica com o que elas mudaram. */
  @Synchronized fun ack(versions: Set<String>) {
    val done = queued().filter { it.getString("version") in versions }
    if (done.isEmpty()) return
    runCatching {
      val index = index()
      for (q in done) entryOf(JSONObject(String(cipher.open(bytes(q.getString("entry")))))).let { index[it.id] = it }
      write(indexFile, cipher.seal(JSONArray(index.values.map(::jsonOf)).toString().toByteArray()))
    }
    for (q in done) File(queueDir, q.getString("version")).delete()
  }

  /** Apaga as cópias. A fila que o app não recolheu fica: pode ser a única cópia de uma senha. */
  @Synchronized fun wipe() {
    mirrorFile.delete()
    indexFile.delete()
  }

  private fun read(file: File): ByteArray? = runCatching { file.readBytes() }.getOrNull()

  private fun write(file: File, bytes: ByteArray) {
    file.parentFile!!.mkdirs()
    val temp = File(file.parentFile, file.name + TEMP)
    FileOutputStream(temp).use {
      it.write(bytes)
      it.fd.sync()
    }
    Files.move(temp.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
  }

  companion object {
    private const val TEMP = ".novo"
    private val ISO = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC)

    fun iso(at: Instant): String = ISO.format(at)

    /** Sempre depois da versão atual, mesmo com o relógio atrasado. */
    fun nextTime(current: String?, now: Instant): String {
      val after = current?.let { runCatching { Instant.parse(it).plusMillis(1) }.getOrNull() }
      return iso(if (after != null && after > now) after else now)
    }

    private fun text(bytes: ByteArray) = java.util.Base64.getEncoder().encodeToString(bytes)
    private fun bytes(text: String) = java.util.Base64.getDecoder().decode(text)
    private fun entryOf(j: JSONObject) = Content.entry(j.getString("id"), j)
    private fun jsonOf(e: Entry) = JSONObject().put("id", e.id).put("name", e.name).put("username", e.username).put("sites", JSONArray(e.sites)).put("apps", JSONArray(e.apps))
  }
}
