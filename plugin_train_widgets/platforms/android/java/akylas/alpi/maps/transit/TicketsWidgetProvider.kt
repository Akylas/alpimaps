package akylas.alpi.maps.transit

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.text.format.DateFormat
import android.view.View
import android.widget.RemoteViews
import java.util.Date

const val EXTRA_TICKET_LEG = "akylas.alpi.maps.transit.TICKET_LEG"

/** Opens the app on the tickets pager, on the code of this train. A request code per train: extras do not tell two intents apart. */
internal fun ticketIntent(context: Context, legKey: String): PendingIntent {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)
    intent?.setAction(ACTION_OPEN_FOLLOW)
    intent?.putExtra(EXTRA_TICKET_LEG, legKey)
    return PendingIntent.getActivity(context, legKey.hashCode() xor 0x71C4, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
}

/** The arrows of the tickets widget. No JS needed: the widget moves with the app killed. */
class TicketPagerReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ACTION_MOVE) {
            TicketPager.move(context, intent.getIntExtra(EXTRA_DELTA, 1))
            TicketsWidgetProvider.updateAll(context)
        }
    }

    companion object {
        const val ACTION_MOVE = "akylas.alpi.maps.transit.TICKET_MOVE"
        const val EXTRA_DELTA = "delta"

        internal fun moveIntent(context: Context, delta: Int): PendingIntent {
            val intent = Intent(context, TicketPagerReceiver::class.java).setAction(ACTION_MOVE).putExtra(EXTRA_DELTA, delta)
            return PendingIntent.getBroadcast(context, 7000 + delta, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }
    }
}

/** The pager of the codes of the trip being taken, as a widget: the code, the train, the seats, arrows for the others. */
class TicketsWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        appWidgetManager.updateAppWidget(appWidgetIds, buildViews(context))
    }

    companion object {
        private const val CODE_SIZE_PX = 560

        @JvmStatic
        fun updateAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, TicketsWidgetProvider::class.java))
            if (ids.isNotEmpty()) {
                manager.updateAppWidget(ids, buildViews(context))
            }
        }

        private fun buildViews(context: Context): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.tickets_widget)
            val now = System.currentTimeMillis()
            val pages = TicketPager.pagesOf(TicketPager.currentTrip(TrainTicketStore.legs(context), now)).filter { it.leg.codes.isNotEmpty() }
            val empty = pages.isEmpty()
            views.setViewVisibility(R.id.tt_empty, if (empty) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.tt_body, if (empty) View.GONE else View.VISIBLE)
            views.setViewVisibility(R.id.tt_hint, if (empty) View.GONE else View.VISIBLE)
            views.setViewVisibility(R.id.tt_prev, if (empty) View.GONE else View.VISIBLE)
            views.setViewVisibility(R.id.tt_next, if (empty) View.GONE else View.VISIBLE)
            if (empty) {
                views.setTextViewText(R.id.tt_title, context.getString(R.string.tf_tickets_widget_label))
                views.setOnClickPendingIntent(R.id.tt_root, openAppIntent(context))
                return views
            }
            val index = TicketPager.indexOf(context, pages, now)
            val page = pages[index]
            val entry = page.entry
            val leg = page.leg
            val timeFormat = DateFormat.getTimeFormat(context)

            views.setTextViewText(R.id.tt_title, context.getString(R.string.tf_tickets_title, index + 1, pages.size))
            views.setOnClickPendingIntent(R.id.tt_prev, TicketPagerReceiver.moveIntent(context, -1))
            views.setOnClickPendingIntent(R.id.tt_next, TicketPagerReceiver.moveIntent(context, 1))

            val show = TrainTicketStore.getShowCodes(context)
            val bitmap = if (show) TicketCodes.render(entry.format, entry.message, entry.encoding, CODE_SIZE_PX) else null
            views.setViewVisibility(R.id.tt_code, if (bitmap != null) View.VISIBLE else View.GONE)
            views.setViewVisibility(R.id.tt_locked, if (bitmap == null) View.VISIBLE else View.GONE)
            if (bitmap != null) {
                views.setImageViewBitmap(R.id.tt_code, bitmap)
            }
            // the code itself, or the lock, opens the pager on this train: from the lock screen the system asks to unlock first
            views.setOnClickPendingIntent(R.id.tt_code_holder, ticketIntent(context, leg.key))

            views.setTextViewText(R.id.tt_badge, leg.product ?: context.getString(R.string.tf_ticket))
            views.setTextViewText(R.id.tt_number, leg.trainNumber ?: "")
            views.setTextViewText(R.id.tt_now, context.getString(if (TicketPager.isCurrentLeg(pages, page, now)) R.string.tf_tickets_now else R.string.tf_tickets_next_label))
            views.setTextViewText(R.id.tt_route, "${timeFormat.format(Date(leg.departureMillis))} ${leg.from} → ${timeFormat.format(Date(leg.arrivalMillis))} ${leg.to}")

            val single = entry.travellers.size <= 1
            val traveller = entry.travellers.firstOrNull()
            views.setTextViewText(
                R.id.tt_who,
                if (single) {
                    traveller?.name ?: ""
                } else {
                    context.getString(R.string.tf_tickets_travellers, entry.travellers.size) + "\n" +
                        entry.travellers.joinToString("\n") { context.getString(R.string.tf_tickets_who, it.name ?: "", it.coach ?: "–", it.seat ?: "–") }
                }
            )
            views.setViewVisibility(R.id.tt_tiles, if (single && traveller?.seat != null) View.VISIBLE else View.GONE)
            views.setTextViewText(R.id.tt_coach, traveller?.coach ?: "–")
            views.setTextViewText(R.id.tt_seat, traveller?.seat ?: "–")
            return views
        }
    }
}
