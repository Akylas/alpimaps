package akylas.alpi.maps.transit

import android.graphics.Bitmap
import android.graphics.Color
import android.util.LruCache
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.MultiFormatWriter
import com.google.zxing.common.BitMatrix

/** Draws the codes of the tickets, black on white, from what the pass holds: no network, nothing but the pass. */
object TicketCodes {
    private val cache = object : LruCache<String, Bitmap>(8) {}

    private fun formatOf(format: String) =
        when (format) {
            "qr" -> BarcodeFormat.QR_CODE
            "aztec" -> BarcodeFormat.AZTEC
            "pdf417" -> BarcodeFormat.PDF_417
            "code128" -> BarcodeFormat.CODE_128
            else -> null
        }

    private fun charset(encoding: String) = if (encoding.equals("utf-8", true) || encoding.equals("utf8", true)) "UTF-8" else "ISO-8859-1"

    private fun matrixOf(format: BarcodeFormat, message: String, encoding: String, width: Int, height: Int): BitMatrix {
        val hints = mapOf(
            EncodeHintType.CHARACTER_SET to charset(encoding),
            // the pass is shown on a white card with its own margin: only a thin quiet zone here
            EncodeHintType.MARGIN to 1
        )
        return MultiFormatWriter().encode(message, format, width, height, hints)
    }

    /**
     * `size`: the side in pixels of a square code (Aztec, QR), the width of a wide one (PDF417, Code 128). Never throws: a code that
     * cannot be drawn is `null` and the ticket still shows its seats.
     */
    @JvmStatic
    @Synchronized
    fun render(format: String, message: String, encoding: String, size: Int): Bitmap? {
        val barcodeFormat = formatOf(format) ?: return null
        val cacheKey = "$format|$encoding|$size|$message"
        cache.get(cacheKey)?.let { return it }
        return try {
            val wide = barcodeFormat == BarcodeFormat.PDF_417 || barcodeFormat == BarcodeFormat.CODE_128
            val matrix = matrixOf(barcodeFormat, message, encoding, size, if (wide) size / 3 else size)
            val pixels = IntArray(matrix.width * matrix.height)
            for (y in 0 until matrix.height) {
                for (x in 0 until matrix.width) {
                    pixels[y * matrix.width + x] = if (matrix.get(x, y)) Color.BLACK else Color.WHITE
                }
            }
            val bitmap = Bitmap.createBitmap(pixels, matrix.width, matrix.height, Bitmap.Config.ARGB_8888)
            cache.put(cacheKey, bitmap)
            bitmap
        } catch (error: Exception) {
            null
        }
    }
}
