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
import org.json.JSONObject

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

    private const val OCTET_MIME = "application/octet-stream"

    // what a file shared with no type, as bytes, or as a zip is called by the apps that do not know pkpass: its content tells
    private val SNIFFED_TYPES = setOf(OCTET_MIME, "application/zip", "application/x-zip-compressed", "binary/octet-stream")
    // files other handlers of the app take (a track, a map): not a pass even when shared as bytes
    private val OTHER_EXTENSIONS = listOf(".gpx", ".geojson", ".kml", ".kmz", ".json", ".txt")

    private fun isOtherFile(name: String) = OTHER_EXTENSIONS.any { name.endsWith(it, true) }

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


    /** The zip magic number: only a zip can be a pass, so any other file is dropped after four bytes, whatever its size */
    private fun isZip(stream: InputStream): Boolean {
        val header = ByteArray(4)
        var read = 0
        while (read < 4) {
            val count = stream.read(header, read, 4 - read)
            if (count < 0) {
                return false
            }
            read += count
        }
        return header[0] == 0x50.toByte() && header[1] == 0x4B.toByte() && header[2] == 0x03.toByte() && header[3] == 0x04.toByte()
    }

    private fun readPassesOf(context: Context, texts: List<String>): List<String> {
        val found = ArrayList<String>()
        for (text in texts) {
            try {
                // the file picker hands over paths of copies in the cache
                val uri = if (text.startsWith("/")) Uri.fromFile(java.io.File(text)) else Uri.parse(text)
                val magic = context.contentResolver.openInputStream(uri)?.use { isZip(it) } ?: continue
                if (!magic) {
                    continue
                }
                val bytes = context.contentResolver.openInputStream(uri)?.use { readAll(it, MAX_FILE_BYTES) } ?: continue
                collect(bytes, 0, found)
            } catch (error: Exception) {
                // a revoked permission, a file gone: the others are still read
            }
        }
        return found
    }

    /** The `pass.json` texts of these files, as a JSON array. A file that cannot be read, or is not a zip, adds nothing. */
    @JvmStatic
    fun readPasses(context: Context, uris: Array<String>): String = JSONArray(readPassesOf(context, uris.toList())).toString()

    /**
     * What a share or an "open with" carries, as `{"passes": [...], "explicit": bool}`; `null` when the intent is not for passes.
     * `explicit`: it said it is one (the type, or the name of the file); else it was only looked into, because the type is the
     * generic one apps give any file. The intent is marked and stripped of what it held, so that an activity created again does not
     * import twice. A file opened (VIEW) that is not a pass is left to the others (a track, a map).
     */
    @JvmStatic
    fun consume(context: Context, intent: Intent?): String? {
        val action = intent?.action
        if (intent == null || intent.getBooleanExtra(EXTRA_CONSUMED, false) || (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE && action != Intent.ACTION_VIEW)) {
            return null
        }
        val uris = urisOf(intent)
        val type = intent.type?.lowercase()
        val names = uris.map { displayName(context, it) }
        val explicit = type == PASS_MIME || type == PASSES_MIME || names.any { isPassName(it) }
        val sniffed = type == null || type in SNIFFED_TYPES
        if (uris.isEmpty() || !(explicit || (sniffed && names.none { isOtherFile(it) }))) {
            return null
        }
        val passes = readPassesOf(context, uris.map { it.toString() })
        if (passes.isEmpty() && !explicit && action == Intent.ACTION_VIEW) {
            return null
        }
        intent.putExtra(EXTRA_CONSUMED, true)
        intent.data = null
        intent.removeExtra(Intent.EXTRA_STREAM)
        intent.clipData = null
        return JSONObject().put("passes", JSONArray(passes)).put("explicit", explicit).toString()
    }
}
