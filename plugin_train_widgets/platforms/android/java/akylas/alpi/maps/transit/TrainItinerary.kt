package akylas.alpi.maps.transit

import android.content.Context
import android.text.format.DateFormat
import java.util.Date
import org.json.JSONObject

/** The change after a train of a followed trip: where to get off, where to get on, and the time between. */
internal data class TrainChange(
    val station: String,
    val arriveMillis: Long,
    val arriveTrack: String?,
    val leaveMillis: Long,
    val leaveTrack: String?,
    val leaveTrackWas: String?,
    val trainName: String,
    val trainNumber: String?,
    val trainColor: Int?,
    val trainTextColor: Int?,
    val minutes: Int,
    val scheduledMinutes: Int,
    /** ok, late (at risk), veryLate (missed or cancelled): the same colors as a row */
    val status: String,
    val cancelled: Boolean,
    val hint: String,
    val showReplan: Boolean
)

private const val MINUTE = 60 * 1000L
private const val RISKY_BELOW = 10

/**
 * A trip is several trains. The follow holds the trains (`legs`: trainName, trainNumber, colors, from, to) and `title`;
 * the model holds the times of each leg and the `connections` between them. Which leg is current comes from the clock.
 */
internal fun itineraryRow(context: Context, follow: JSONObject, model: JSONObject?, now: Long): TrainRow? {
    val legsFollow = follow.optJSONArray("legs")
    val legsModel = model?.optJSONArray("legs")
    if (model == null || legsFollow == null || legsModel == null) {
        return null
    }
    val count = minOf(legsFollow.length(), legsModel.length())
    if (count == 0) {
        return null
    }
    val connections = model.optJSONArray("connections")
    fun connectionMinutes(index: Int) = connections?.optJSONObject(index)?.optInt("minutes", 60)
    val current = (0 until count).firstOrNull { legsModel.getJSONObject(it).getLong("arrivalMillis") > now } ?: (count - 1)
    // the change before the current train already failed: show the train we arrived on, and the one that left
    val missedBefore = current > 0 && (connectionMinutes(current - 1) ?: 60) <= 0
    val shown = if (missedBefore) current - 1 else current
    val legFollow = legsFollow.getJSONObject(shown)
    val legModel = legsModel.getJSONObject(shown)
    val timeFormat = DateFormat.getTimeFormat(context)
    val title = follow.optString("title")

    val departure = legModel.getLong("departureMillis")
    val arrival = legModel.getLong("arrivalMillis")
    val waiting = now < departure && !missedBefore
    val time = if (waiting) departure else arrival
    val scheduled = if (waiting) legModel.getLong("scheduledDepartureMillis") else legModel.getLong("scheduledArrivalMillis")
    val delay = ((time - scheduled) / MINUTE).toInt()

    var changeStatus = "ok"
    var change: TrainChange? = null
    if (shown + 1 < count) {
        val next = legsFollow.getJSONObject(shown + 1)
        val nextModel = legsModel.getJSONObject(shown + 1)
        val nextDeparture = nextModel.getLong("departureMillis")
        val connection = connections?.optJSONObject(shown)
        val minutes = connection?.optInt("minutes", 60) ?: 60
        val scheduledMinutes = connection?.optInt("scheduledMinutes", minutes) ?: minutes
        val arriveTrack = legModel.optString("arrivalTrack").ifEmpty { null }
        val leaveTrack = nextModel.optString("track").ifEmpty { null }
        val leaveTrackWas = nextModel.optString("trackWas").ifEmpty { null }
        val nextName = listOfNotNull(next.optString("trainName"), next.optString("trainNumber").ifEmpty { null }).joinToString(" ")
        val cancelledNext = nextModel.optBoolean("cancelled", false)
        val arrivalDelay = ((arrival - legModel.getLong("scheduledArrivalMillis")) / MINUTE).toInt()
        val (status, hint) = when {
            cancelledNext -> "veryLate" to context.getString(R.string.tf_hint_cancelled, nextName)
            minutes <= 0 -> "veryLate" to context.getString(R.string.tf_hint_missed, nextName, timeFormat.format(Date(nextDeparture)))
            minutes < minOf(scheduledMinutes, RISKY_BELOW) -> "late" to context.getString(R.string.tf_hint_risk, arrivalDelay)
            leaveTrackWas != null && leaveTrack != null -> "ok" to context.getString(R.string.tf_hint_track_changed, leaveTrackWas, leaveTrack)
            arriveTrack != null && leaveTrack != null -> "ok" to context.getString(R.string.tf_hint_platform, arriveTrack, leaveTrack)
            else -> "ok" to context.getString(R.string.tf_hint_unknown)
        }
        changeStatus = status
        // the seats of the next train, from its tickets: no code here, a notification shows on the lock screen
        val nextSeats = TrainTicketStore.legForTrip(context, next.optString("tripId").ifEmpty { null })?.seatLine(context)
        change = TrainChange(
            station = legFollow.optString("to"),
            arriveMillis = arrival,
            arriveTrack = arriveTrack,
            leaveMillis = nextDeparture,
            leaveTrack = leaveTrack,
            leaveTrackWas = leaveTrackWas,
            trainName = next.optString("trainName"),
            trainNumber = next.optString("trainNumber").ifEmpty { null },
            trainColor = TrainFollowStore.parseColor(next.optString("trainColor")),
            trainTextColor = TrainFollowStore.parseColor(next.optString("trainTextColor")),
            minutes = minutes,
            scheduledMinutes = scheduledMinutes,
            status = status,
            cancelled = cancelledNext,
            hint = if (nextSeats == null) hint else hint + "\n" + context.getString(R.string.tf_next_seats, nextName, nextSeats),
            showReplan = status == "veryLate"
        )
    }
    val delayStatus = if (delay >= 15) "veryLate" else if (delay >= 2) "late" else "ok"
    val status = when {
        legModel.optBoolean("cancelled", false) -> "cancelled"
        changeStatus == "veryLate" -> "veryLate"
        changeStatus == "late" && delayStatus == "ok" -> "late"
        else -> delayStatus
    }

    val arrivedLast = shown == count - 1 && now >= arrival && !missedBefore
    // on board, the track that matters is where we get off
    val track = (if (waiting) legModel.optString("track") else legModel.optString("arrivalTrack")).ifEmpty { null }
    val heading = when {
        missedBefore -> context.getString(R.string.tf_title_change_missed, legFollow.optString("to"))
        waiting -> title
        arrivedLast -> context.getString(R.string.tf_title_arrived, legFollow.optString("to"))
        else -> context.getString(R.string.tf_on_board_arrive, legFollow.optString("to"))
    }
    val detail = if (waiting) {
        val next = listOfNotNull(legFollow.optString("trainName"), legFollow.optString("trainNumber").ifEmpty { null }).joinToString(" ")
        context.getString(R.string.tf_detail_leaves, next, timeFormat.format(Date(departure)))
    } else {
        null
    }
    val ticket = TrainTicketStore.legForTrip(context, legFollow.optString("tripId").ifEmpty { null })
    return TrainRow(
        id = follow.getString("id"),
        trainName = legFollow.optString("trainName"),
        trainNumber = legFollow.optString("trainNumber").ifEmpty { null },
        trainColor = TrainFollowStore.parseColor(legFollow.optString("trainColor")),
        trainTextColor = TrainFollowStore.parseColor(legFollow.optString("trainTextColor")),
        stopName = heading,
        origin = null,
        track = track,
        trackIsArrival = !waiting,
        timeMillis = time,
        scheduledMillis = scheduled,
        departureMillis = if (waiting) 0L else departure,
        delayMinutes = delay,
        status = status,
        fetchedAtMillis = model.optLong("fetchedAtMillis", 0L),
        expiresAtMillis = model.optLong("expiresAtMillis", arrival + 60 * MINUTE),
        isItinerary = true,
        legFrom = legFollow.optString("from").ifEmpty { null },
        legTo = legFollow.optString("to").ifEmpty { null },
        change = change,
        countdownMillis = time,
        detailText = detail,
        seatLine = ticket?.seatLine(context),
        ticketLegKey = ticket?.takeIf { it.codes.isNotEmpty() }?.key
    )
}
