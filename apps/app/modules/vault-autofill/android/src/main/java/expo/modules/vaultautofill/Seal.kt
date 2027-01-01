package expo.modules.vaultautofill

import org.json.JSONObject
import java.nio.ByteBuffer
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/** Único erro ao abrir algo do cofre: não diz o motivo nem leva conteúdo. */
class VaultOpenException : Exception("Não deu para abrir.")

/** Quem é a linha: entra como dado autenticado, então uma não se passa por outra. */
data class ItemIds(val vaultId: String, val itemId: String, val versionId: String)

/** O mesmo formato de `packages/domain/src/vault/seal.ts` (conferido pelos vetores de lá). */
object Seal {
  private const val VERSION: Byte = 1
  private const val NONCE = 12
  private const val TAG = 16
  private const val BLOCK = 256
  private const val LENGTH = 4
  private const val SEALED_MAX = 131_072

  private fun context(ids: ItemIds) = "glife-cofre/1|item|${ids.vaultId}|${ids.itemId}|${ids.versionId}".toByteArray()

  fun openItem(key: ByteArray, ids: ItemIds, sealed: String): JSONObject {
    try {
      val raw = Base64.getDecoder().decode(sealed)
      if (raw.size < 1 + NONCE + TAG + LENGTH || raw[0] != VERSION) throw VaultOpenException()
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(TAG * 8, raw, 1, NONCE))
      cipher.updateAAD(context(ids))
      val plain = cipher.doFinal(raw, 1 + NONCE, raw.size - 1 - NONCE)
      val length = ByteBuffer.wrap(plain).int
      if (length < 0 || length > plain.size - LENGTH) throw VaultOpenException()
      return JSONObject(String(plain, LENGTH, length, Charsets.UTF_8))
    } catch (_: Exception) {
      throw VaultOpenException()
    }
  }

  fun sealItem(key: ByteArray, ids: ItemIds, content: JSONObject, random: SecureRandom = SecureRandom()): String {
    val text = content.toString().toByteArray()
    val padded = ByteArray((text.size + LENGTH + BLOCK - 1) / BLOCK * BLOCK)
    ByteBuffer.wrap(padded).putInt(text.size).put(text)
    val nonce = ByteArray(NONCE).also(random::nextBytes)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(TAG * 8, nonce))
    cipher.updateAAD(context(ids))
    val sealed = Base64.getEncoder().encodeToString(byteArrayOf(VERSION) + nonce + cipher.doFinal(padded))
    require(sealed.length <= SEALED_MAX) { "item grande demais" }
    return sealed
  }
}
