package expo.modules.vaultautofill

import java.security.SecureRandom

/** Mesmas letras e regra de `packages/domain/src/vault/generator.ts` (um teste do app compara os dois). */
object Generator {
  const val LOWER = "abcdefghijklmnopqrstuvwxyz"
  const val UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
  const val DIGITS = "0123456789"
  const val SYMBOLS = "!@#$%&*-_=+?."
  const val LENGTH = 20
  const val MIN = 8

  /** `limit`: o máximo que o campo aceita. */
  fun length(limit: Int?) = if (limit != null && limit >= MIN) minOf(LENGTH, limit) else LENGTH

  fun password(length: Int, symbols: Boolean, random: SecureRandom = SecureRandom()): String {
    val groups = listOfNotNull(LOWER, UPPER, DIGITS, SYMBOLS.takeIf { symbols })
    val letters = groups.joinToString("")
    while (true) {
      // nextInt(limite) já descarta os valores que criariam viés.
      val out = String(CharArray(length) { letters[random.nextInt(letters.length)] })
      if (groups.all { g -> out.any { it in g } }) return out
    }
  }
}
