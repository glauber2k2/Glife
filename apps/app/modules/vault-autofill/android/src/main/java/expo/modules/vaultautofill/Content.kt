package expo.modules.vaultautofill

import org.json.JSONArray
import org.json.JSONObject

/** Mudanças no conteúdo de um item, com os limites de `itemContentSchema`. Nunca altera o objeto recebido. */
object Content {
  private const val PLACES = 20

  fun strings(content: JSONObject, name: String): List<String> = content.optJSONArray(name)?.let { a -> List(a.length()) { a.getString(it) } }.orEmpty()
  fun entry(id: String, content: JSONObject) = Entry(id, content.optString("name"), content.optString("username"), strings(content, "sites"), strings(content, "apps"))

  fun login(target: Target, username: String, password: String, now: String): JSONObject = link(
    JSONObject().put("kind", "login").put("name", nameFor(target)).put("username", username.take(500)).put("password", password).put("sites", JSONArray()).put("apps", JSONArray())
      .put("notes", "").put("favorite", false).put("passwordChangedAt", now),
    target,
  )

  fun withPassword(old: JSONObject, password: String, now: String): JSONObject =
    if (old.optString("password") == password) old else copy(old).put("password", password).put("passwordChangedAt", now)

  fun withUsername(old: JSONObject, username: String): JSONObject = copy(old).put("username", username.take(500))

  /** Lembra que a conta é usada aqui. O mesmo objeto de volta: já lembrava, ou não cabe mais. */
  fun link(old: JSONObject, target: Target): JSONObject {
    val (field, place) = when (target) {
      is Target.Site -> "sites" to cleanHost(target.host)
      is Target.App -> "apps" to appLink(target)
    }
    // A assinatura entra no lugar do pacote sozinho, que veio de uma importação.
    val places = strings(old, field).filter { target !is Target.App || it != target.pkg }
    val known = when (target) {
      is Target.Site -> place in places
      is Target.App -> places.any { packageOf(it) == target.pkg && it.substringAfter('#') in target.certs }
    }
    if (known || places.size >= PLACES || place.length > (if (target is Target.App) 200 else 253)) return old
    return copy(old).put(field, JSONArray(places + place))
  }

  private fun copy(old: JSONObject) = JSONObject(old.toString())
}
