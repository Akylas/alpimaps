package akylas.alpi.maps.transit

import android.content.Context
import java.text.Normalizer
import org.json.JSONObject

/** a page of the tickets widget: one code of one train */
internal data class TicketPageRef(val leg: TicketLeg, val codeIndex: Int) {
    val entry get() = leg.codes[codeIndex]
}

/**
 * The pages of the tickets widget: the codes of the trip being taken, a train after the other. It opens on the code of the train being
 * taken and moves on to the next train by itself once the first arrived; the arrows move it by hand until then.
 */
internal object TicketPager {
    private const val HOUR = 60 * 60 * 1000L
    // a wait longer than this is a stay: another trip
    private const val MAX_CONNECTION = 6 * HOUR
    private const val KEY_AUTO = "auto"
    private const val KEY_INDEX = "index"

    private fun normalize(name: String) =
        Normalizer.normalize(name, Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").lowercase().replace(Regex("[^a-z0-9]+"), " ").trim()

    private fun sameStation(first: String, second: String): Boolean {
        val firstName = normalize(first)
        val secondName = normalize(second)
        return firstName.isNotEmpty() && secondName.isNotEmpty() && (firstName == secondName || firstName.contains(secondName) || secondName.contains(firstName))
    }

    private fun continues(previous: TicketLeg, next: TicketLeg): Boolean {
        val wait = next.departureMillis - previous.arrivalMillis
        return wait in 0L..MAX_CONNECTION && sameStation(previous.to, next.from)
    }

    /** the trip of the train being taken, or the next one to come; the last one when all are over */
    fun currentTrip(legs: List<TicketLeg>, now: Long): List<TicketLeg> {
        if (legs.isEmpty()) {
            return emptyList()
        }
        val current = legs.indexOfFirst { it.arrivalMillis > now }.let { if (it < 0) legs.lastIndex else it }
        var start = current
        while (start > 0 && continues(legs[start - 1], legs[start])) {
            start--
        }
        var end = current
        while (end + 1 < legs.size && continues(legs[end], legs[end + 1])) {
            end++
        }
        return legs.subList(start, end + 1)
    }

    fun pagesOf(trip: List<TicketLeg>): List<TicketPageRef> = trip.flatMap { leg -> leg.codes.indices.map { TicketPageRef(leg, it) } }

    /** the first page of the train being taken */
    private fun autoIndex(pages: List<TicketPageRef>, now: Long): Int {
        val index = pages.indexOfFirst { it.leg.arrivalMillis > now }
        return if (index >= 0) index else pages.indexOfFirst { it.leg.key == pages.last().leg.key }.coerceAtLeast(0)
    }

    /** where the widget is: the user's arrows, until the train being taken changes and it goes to its first code */
    fun indexOf(context: Context, pages: List<TicketPageRef>, now: Long): Int {
        if (pages.isEmpty()) {
            return 0
        }
        val auto = autoIndex(pages, now)
        val state = TrainTicketStore.pagerState(context)
        if (state.optString(KEY_AUTO) != pages[auto].leg.key) {
            TrainTicketStore.savePagerState(context, JSONObject().put(KEY_AUTO, pages[auto].leg.key).put(KEY_INDEX, auto))
            return auto
        }
        return state.optInt(KEY_INDEX, auto).coerceIn(0, pages.lastIndex)
    }

    fun move(context: Context, delta: Int) {
        val now = System.currentTimeMillis()
        val pages = pagesOf(currentTrip(TrainTicketStore.legs(context), now))
        if (pages.isEmpty()) {
            return
        }
        val index = (indexOf(context, pages, now) + delta).mod(pages.size)
        val state = TrainTicketStore.pagerState(context)
        TrainTicketStore.savePagerState(context, state.put(KEY_INDEX, index))
    }

    fun isCurrentLeg(pages: List<TicketPageRef>, page: TicketPageRef, now: Long) = pages.firstOrNull { it.leg.arrivalMillis > now }?.leg?.key == page.leg.key
}
