package akylas.alpi.maps.transit

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.util.zip.ZipInputStream
import org.json.JSONArray

/**
 * Reads what Android hands the app for a pass: a `.pkpass` (a zip with a `pass.json`), several of them (`SEND_MULTIPLE`), or a
 * `.pkpasses` / zip holding several. Only the text of each `pass.json` leaves here: the app decides what is a train ticket.
 * What is read is untrusted: sizes and counts are capped, nothing is written to disk.
 */
object TicketImport {
    const val EXTRA_CONSUMED = "akylas.alpi.maps.transit.PASSES_CONSUMED"
    private const val MAX_FILE_BYTES = 8 * 1024 * 1024
    private const val MAX_PASS_JSON_BYTES = 1024 * 1024
    private const val MAX_PASSES = 60
    private const val MAX_DEPTH = 3
    private const val PASS_MIME = "application/vnd.apple.pkpass"
    private const val PASSES_MIME = "application/vnd.apple.pkpasses"

    @Suppress("DEPRECATION")
    private fun urisOf(intent: Intent): List<Uri> {
        val uris = LinkedHashSet<Uri>()
        intent.data?.let { uris.add(it) }
        intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)?.let { uris.add(it) }
        intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)?.let { uris.addAll(it) }
        intent.clipData?.let { clip -> for (index in 0 until clip.itemCount) clip.getItemAt(index).uri?.let { uris.add(it) } }
        return uris.toList()
    }

    private fun displayName(context: Context, uri: Uri): String {
        if (uri.scheme == "content") {
            try {
                context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                    if (cursor.moveToFirst()) {
                        return cursor.getString(0) ?: ""
                    }
                }
            } catch (error: Exception) {
                // a provider that does not answer: the path is all there is
            }
        }
        return uri.lastPathSegment ?: ""
    }

    private fun isPassName(name: String) = name.endsWith(".pkpass", true) || name.endsWith(".pkpasses", true)

    private fun isPassIntent(context: Context, intent: Intent): Boolean {
        val action = intent.action
        if (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE && action != Intent.ACTION_VIEW) {
            return false
        }
        if (intent.getBooleanExtra(EXTRA_CONSUMED, false)) {
            return false
        }
        val type = intent.type?.lowercase()
        if (type == PASS_MIME || type == PASSES_MIME) {
            return true
        }
        // a file manager or a mail app often calls it `application/octet-stream`: its name tells
        return urisOf(intent).any { isPassName(displayName(context, it)) }
    }

    private fun readAll(stream: InputStream, limit: Int): ByteArray? {
        val out = ByteArrayOutputStream()
        val buffer = ByteArray(16 * 1024)
        while (true) {
            val count = stream.read(buffer)
            if (count < 0) {
                break
            }
            if (out.size() + count > limit) {
                return null
            }
            out.write(buffer, 0, count)
        }
        return out.toByteArray()
    }

    /** A pass is the zip with `pass.json` at its root; a bundle holds zips. Any other bytes hold nothing. */
    private fun collect(bytes: ByteArray, depth: Int, found: MutableList<String>) {
        if (depth > MAX_DEPTH || found.size >= MAX_PASSES) {
            return
        }
        try {
            ZipInputStream(ByteArrayInputStream(bytes)).use { zip ->
                while (found.size < MAX_PASSES) {
                    val entry = zip.nextEntry ?: break
                    if (entry.isDirectory) {
                        continue
                    }
                    val name = entry.name.lowercase()
                    if (name == "pass.json") {
                        readAll(zip, MAX_PASS_JSON_BYTES)?.let { found.add(String(it, Charsets.UTF_8)) }
                    } else if (name.endsWith(".pkpass") || name.endsWith(".zip") || name.endsWith(".pkpasses")) {
                        readAll(zip, MAX_FILE_BYTES)?.let { collect(it, depth + 1, found) }
                    }
                }
            }
        } catch (error: Exception) {
            // not a zip, or a broken one: nothing to read
        }
    }

    /** The `pass.json` texts of these files, as a JSON array. A file that cannot be read adds nothing. */
    @JvmStatic
    fun readPasses(context: Context, uris: Array<String>): String {
        val found = ArrayList<String>()
        for (text in uris) {
            try {
                // the file picker hands over paths of copies in the cache
                val uri = if (text.startsWith("/")) Uri.fromFile(java.io.File(text)) else Uri.parse(text)
                val bytes = context.contentResolver.openInputStream(uri)?.use { readAll(it, MAX_FILE_BYTES) } ?: continue
                collect(bytes, 0, found)
            } catch (error: Exception) {
                // a revoked permission, a file gone: the others are still read
            }
        }
        return JSONArray(found).toString()
    }

    /**
     * What a share or an "open with" carries, as `readPasses` says it; `null` when the intent is not about passes.
     * The intent is marked and stripped of what it held, so that an activity that is created again does not import twice.
     */
    @JvmStatic
    fun consume(context: Context, intent: Intent?): String? {
        if (intent == null || !isPassIntent(context, intent)) {
            return null
        }
        val uris = urisOf(intent).map { it.toString() }.toTypedArray()
        val json = readPasses(context, uris)
        intent.putExtra(EXTRA_CONSUMED, true)
        intent.data = null
        intent.removeExtra(Intent.EXTRA_STREAM)
        intent.clipData = null
        return json
    }
}
