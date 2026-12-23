package akylas.alpi.maps.transit

import android.content.Context
import android.graphics.Color
import org.json.JSONArray
import org.json.JSONObject

/** One followed train as the widget draws it: the stored follow, overridden by the last fetched state when there is one. */
internal data class TrainRow(
    val id: String,
    val trainName: String,
    val trainNumber: String?,
    val trainColor: Int?,
    val trainTextColor: Int?,
    val stopName: String,
    val origin: String?,
    /** the one the tile shows: where it leaves from, or where it arrives when `trackIsArrival` */
    val track: String?,
    val trackIsArrival: Boolean = false,
    val timeMillis: Long,
    val scheduledMillis: Long,
    /** 0 when unknown */
    val departureMillis: Long,
    val delayMinutes: Int,
    val status: String,
    val fetchedAtMillis: Long,
    val expiresAtMillis: Long,
    // itinerary rows only: the text is composed by the follow, not from an arrival
    val isItinerary: Boolean = false,
    val legFrom: String? = null,
    val legTo: String? = null,
    val change: TrainChange? = null,
    /** the time on the row, when still to come: the countdown beside it ticks by itself, with no redraw */
    val countdownMillis: Long = 0L,
    /** a small line under the time: where the train comes from */
    val detailText: String? = null,
    /** the seats of the train, from its tickets; and the key of its ticket leg, when it has codes to show */
    val seatLine: String? = null,
    val ticketLegKey: String? = null
)

object TrainFollowStore {
    const val MAX_FOLLOWS = 3
    const val RESULT_ADDED = 0
    const val RESULT_EXISTS = 1
    const val RESULT_FULL = 2

    private const val PREFS = "alpimaps_train_follow"
    private const val KEY_FOLLOWS = "follows"
    private const val KEY_MODELS = "models"
    private const val KEY_HIDDEN = "hidden_notifications"
    private const val KEEP_AFTER_ARRIVAL = 60 * 60 * 1000L

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun readFollows(context: Context) = JSONArray(prefs(context).getString(KEY_FOLLOWS, "[]"))

    private fun readModels(context: Context) = JSONObject(prefs(context).getString(KEY_MODELS, "{}"))

    private fun readHidden(context: Context) = JSONArray(prefs(context).getString(KEY_HIDDEN, "[]"))

    private fun JSONArray.ids() = (0 until length()).map { getString(it) }

    @JvmStatic
    @Synchronized
    fun getFollowsJson(context: Context): String = readFollows(context).toString()

    @JvmStatic
    @Synchronized
    fun getModelsJson(context: Context): String = readModels(context).toString()

    /** the follows whose notification the user swiped away: they stay followed, and come back when the user asks */
    @JvmStatic
    @Synchronized
    fun getHiddenNotificationsJson(context: Context): String = readHidden(context).toString()

    internal fun hiddenNotifications(context: Context): Set<String> = synchronized(this) { readHidden(context).ids().toSet() }

    @JvmStatic
    @Synchronized
    fun setNotificationHidden(context: Context, id: String, hidden: Boolean) {
        val ids = readHidden(context).ids().filter { it != id } + if (hidden) listOf(id) else emptyList<String>()
        prefs(context).edit().putString(KEY_HIDDEN, JSONArray(ids).toString()).apply()
        TrainNotifier.update(context)
    }

    @JvmStatic
    @Synchronized
    fun addFollow(context: Context, followJson: String): Int {
        val follows = readFollows(context)
        val follow = JSONObject(followJson)
        val id = follow.getString("id")
        for (index in 0 until follows.length()) {
            if (follows.getJSONObject(index).getString("id") == id) {
                return RESULT_EXISTS
            }
        }
        if (follows.length() >= MAX_FOLLOWS) {
            return RESULT_FULL
        }
        follows.put(follow)
        prefs(context).edit().putString(KEY_FOLLOWS, follows.toString()).apply()
        onChanged(context)
        return RESULT_ADDED
    }

    @JvmStatic
    @Synchronized
    fun removeFollow(context: Context, id: String) {
        val follows = readFollows(context)
        val kept = JSONArray()
        for (index in 0 until follows.length()) {
            val follow = follows.getJSONObject(index)
            if (follow.getString("id") != id) {
                kept.put(follow)
            }
        }
        val models = readModels(context)
        models.remove(id)
        val hidden = JSONArray(readHidden(context).ids().filter { it != id })
        prefs(context).edit().putString(KEY_FOLLOWS, kept.toString()).putString(KEY_MODELS, models.toString()).putString(KEY_HIDDEN, hidden.toString()).apply()
        if (kept.length() == 0) {
            TrainFollowScheduler.cancel(context)
        }
        onChanged(context)
    }

    @JvmStatic
    @Synchronized
    fun saveModel(context: Context, id: String, modelJson: String) {
        val models = readModels(context)
        models.put(id, JSONObject(modelJson))
        prefs(context).edit().putString(KEY_MODELS, models.toString()).apply()
        onChanged(context)
    }

    @JvmStatic
    @Synchronized
    fun hasFollows(context: Context) = readFollows(context).length() > 0

    /** widgets and notifications both follow the store: a notification must work with no widget placed */
    private fun onChanged(context: Context) {
        TrainWidgetProvider.updateAll(context)
        TicketsWidgetProvider.updateAll(context)
        TrainNotifier.update(context)
    }

    internal fun parseColor(value: String?): Int? =
        try {
            if (value.isNullOrEmpty()) null else Color.parseColor(value)
        } catch (error: IllegalArgumentException) {
            null
        }

    @Synchronized
    internal fun readRows(context: Context): List<TrainRow> {
        val follows = readFollows(context)
        val models = readModels(context)
        val now = System.currentTimeMillis()
        return (0 until follows.length()).mapNotNull { index ->
            val follow = follows.getJSONObject(index)
            val model = models.optJSONObject(follow.getString("id"))
            if (follow.optString("kind") == "itinerary") {
                return@mapNotNull itineraryRow(context, follow, model, now)
            }
            val scheduled = follow.getLong("scheduledArrivalMillis")
            TrainRow(
                id = follow.getString("id"),
                trainName = follow.optString("trainName"),
                trainNumber = follow.optString("trainNumber").ifEmpty { null },
                trainColor = parseColor(follow.optString("trainColor")),
                trainTextColor = parseColor(follow.optString("trainTextColor")),
                stopName = follow.optString("stopName"),
                origin = follow.optString("origin").ifEmpty { null },
                track = model?.optString("track")?.ifEmpty { null },
                trackIsArrival = true,
                timeMillis = model?.optLong("timeMillis", scheduled) ?: scheduled,
                scheduledMillis = model?.optLong("scheduledMillis", scheduled) ?: scheduled,
                departureMillis = model?.optLong("departureMillis", 0L) ?: 0L,
                delayMinutes = model?.optInt("delayMinutes", 0) ?: 0,
                status = model?.optString("status", "ok") ?: "ok",
                fetchedAtMillis = model?.optLong("fetchedAtMillis", 0L) ?: 0L,
                expiresAtMillis = model?.optLong("expiresAtMillis", scheduled + KEEP_AFTER_ARRIVAL) ?: (scheduled + KEEP_AFTER_ARRIVAL),
                countdownMillis = model?.optLong("timeMillis", scheduled) ?: scheduled,
                detailText = follow.optString("origin").ifEmpty { null }?.let { context.getString(R.string.tf_from, it) }
            )
        }.sortedBy { it.timeMillis }
    }
}
