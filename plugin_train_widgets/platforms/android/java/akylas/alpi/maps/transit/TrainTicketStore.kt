package akylas.alpi.maps.transit

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

internal data class TicketTraveller(val name: String?, val coach: String?, val seat: String?, val travelClass: String?)

internal data class TicketCodeEntry(val format: String, val message: String, val encoding: String, val travellers: List<TicketTraveller>)

/** One train of the tickets: the legs are written by the app (`ticketLegs.ts`), which owns what they hold. */
internal data class TicketLeg(
    val key: String,
    val tripId: String?,
    val product: String?,
    val trainNumber: String?,
    val from: String,
    val to: String,
    val departureMillis: Long,
    val arrivalMillis: Long,
    val codes: List<TicketCodeEntry>
)

/**
 * The tickets read from passes, on the phone only: the widget and the notifications read them with no app running.
 * The app writes the whole list (`saveLegsJson`), the widget only reads it.
 */
object TrainTicketStore {
    private const val PREFS = "alpimaps_train_tickets"
    private const val KEY_LEGS = "legs"
    private const val KEY_SHOW_CODES = "show_codes"
    private const val KEY_PAGER = "pager"
    // a train that arrived long ago is over, whatever the app did not get to clean
    private const val HARD_EXPIRY = 36 * 60 * 60 * 1000L

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    @JvmStatic
    @Synchronized
    fun getLegsJson(context: Context): String = prefs(context).getString(KEY_LEGS, "[]") ?: "[]"

    @JvmStatic
    @Synchronized
    fun saveLegsJson(context: Context, json: String) {
        JSONArray(json)
        prefs(context).edit().putString(KEY_LEGS, json).apply()
        TrainWidgetProvider.updateAll(context)
        TicketsWidgetProvider.updateAll(context)
        TrainNotifier.update(context)
    }

    @JvmStatic
    fun getShowCodes(context: Context) = prefs(context).getBoolean(KEY_SHOW_CODES, true)

    @JvmStatic
    fun setShowCodes(context: Context, show: Boolean) {
        prefs(context).edit().putBoolean(KEY_SHOW_CODES, show).apply()
        TicketsWidgetProvider.updateAll(context)
    }

    internal fun pagerState(context: Context) = prefs(context).getString(KEY_PAGER, null)?.let { JSONObject(it) } ?: JSONObject()

    internal fun savePagerState(context: Context, state: JSONObject) {
        prefs(context).edit().putString(KEY_PAGER, state.toString()).apply()
    }

    private fun travellerOf(json: JSONObject) =
        TicketTraveller(json.optString("name").ifEmpty { null }, json.optString("coach").ifEmpty { null }, json.optString("seat").ifEmpty { null }, json.optString("travelClass").ifEmpty { null })

    @Synchronized
    internal fun legs(context: Context): List<TicketLeg> {
        val array = JSONArray(getLegsJson(context))
        val now = System.currentTimeMillis()
        return (0 until array.length()).mapNotNull { index ->
            val json = array.getJSONObject(index)
            val departure = json.getLong("departureMillis")
            val arrival = json.optLong("arrivalMillis", departure + 4 * 60 * 60 * 1000L)
            if (now - arrival > HARD_EXPIRY) {
                return@mapNotNull null
            }
            val codes = json.optJSONArray("codes") ?: JSONArray()
            TicketLeg(
                key = json.getString("key"),
                tripId = json.optString("tripId").ifEmpty { null },
                product = json.optString("product").ifEmpty { null },
                trainNumber = json.optString("trainNumber").ifEmpty { null },
                from = json.optString("from"),
                to = json.optString("to"),
                departureMillis = departure,
                arrivalMillis = arrival,
                codes = (0 until codes.length()).map { codeIndex ->
                    val entry = codes.getJSONObject(codeIndex)
                    val code = entry.getJSONObject("code")
                    val travellers = entry.optJSONArray("travellers") ?: JSONArray()
                    TicketCodeEntry(code.getString("format"), code.getString("message"), code.optString("encoding", "iso-8859-1"), (0 until travellers.length()).map { travellerOf(travellers.getJSONObject(it)) })
                }
            )
        }.sortedBy { it.departureMillis }
    }

    internal fun legForTrip(context: Context, tripId: String?): TicketLeg? = if (tripId == null) null else legs(context).firstOrNull { it.tripId == tripId }
}

/** The seats of a leg as one line: `Coach 5 · Seats 12, 13, 14`. Nothing when the tickets have no seat. */
internal fun TicketLeg.seatLine(context: Context): String? {
    val travellers = codes.flatMap { it.travellers }.filter { it.seat != null }
    if (travellers.isEmpty()) {
        return null
    }
    val coaches = travellers.mapNotNull { it.coach }.distinct()
    val seats = travellers.mapNotNull { it.seat }
    return if (coaches.size <= 1) {
        val seatsText = context.resources.getQuantityString(R.plurals.tf_seats, seats.size, seats.joinToString(", "))
        listOfNotNull(coaches.firstOrNull()?.let { context.getString(R.string.tf_coach_number, it) }, seatsText).joinToString(" · ")
    } else {
        travellers.joinToString(" · ") { context.getString(R.string.tf_coach_seat, it.coach ?: "?", it.seat) }
    }
}

internal fun TicketLeg.travellerCount() = codes.sumOf { it.travellers.size }
