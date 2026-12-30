package expo.modules.photoexport

import android.content.ClipData
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException

class PhotoExportModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PhotoExport")

    Constant("canSave") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q }

    AsyncFunction("share") { uris: List<String>, mime: String ->
      val list = ArrayList(uris.map { Uri.parse(it) })
      val send = if (list.size == 1) {
        Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_STREAM, list[0])
      } else {
        Intent(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, list)
      }
      send.type = mime
      // A permissão de leitura acompanha o ClipData, inclusive pelo seletor do sistema.
      val clip = ClipData.newRawUri(null, list[0])
      list.drop(1).forEach { clip.addItem(ClipData.Item(it)) }
      send.clipData = clip
      send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      appContext.throwingActivity.startActivity(Intent.createChooser(send, null))
    }

    AsyncFunction("save") { uri: String, name: String, mime: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) throw IOException("Salvar em Imagens exige o Android 10")
      savePicture(Uri.parse(uri), name, mime).toString()
    }

    // Só alcança imagens criadas pelo próprio app: sem permissão extra, o sistema recusa as outras.
    AsyncFunction("discard") { uris: List<String> ->
      uris.forEach { context.contentResolver.delete(Uri.parse(it), null, null) }
    }
  }

  /** Pendente até a cópia terminar: a galeria do aparelho nunca mostra um arquivo pela metade. */
  @RequiresApi(Build.VERSION_CODES.Q)
  private fun savePicture(from: Uri, name: String, mime: String): Uri {
    val resolver = context.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.Images.Media.DISPLAY_NAME, name)
      put(MediaStore.Images.Media.MIME_TYPE, mime)
      put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/Glife")
      put(MediaStore.Images.Media.IS_PENDING, 1)
    }
    val target = resolver.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values)
      ?: throw IOException("Imagens indisponível")
    try {
      val input = resolver.openInputStream(from) ?: throw IOException("Foto indisponível")
      input.use { source ->
        val output = resolver.openOutputStream(target) ?: throw IOException("Imagens indisponível")
        output.use { source.copyTo(it) }
      }
      resolver.update(target, ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }, null, null)
      return target
    } catch (e: Exception) {
      resolver.delete(target, null, null)
      throw e
    }
  }
}
