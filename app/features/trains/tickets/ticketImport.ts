import { alert } from '@nativescript-community/ui-dialogs';
import { openFilePicker } from '@nativescript-community/ui-document-picker';
import { Utils } from '@nativescript/core';
import { showError } from '@shared/utils/showError';
import { get } from 'svelte/store';
import { showSettingsSheet } from '~/components/ui/sheetOptions';
import { type IgnoredPasses, type ImportPlan, planImport } from '~/features/trains/tickets/importPlan';
import { realtimeSourceOf } from '~/features/trains/tickets/operators';
import { type TicketLeg, type TicketTrip, groupTrips, legArrivalOf, tripTitle } from '~/features/trains/tickets/ticketLegs';
import { type ResolvedTicketLeg, followableItinerary, liveArrivalOf, resolveTicketLeg } from '~/features/trains/tickets/ticketResolve';
import { ticketService } from '~/features/trains/tickets/ticketService';
import { passedVerdict } from '~/features/trains/tickets/ticketLifecycle';
import { trainFollowService } from '~/features/trains/TrainFollowService';
import { trainFollowSupported } from '~/features/trains/trainFollowSupported';
import { lc } from '~/helpers/locale';
import { showSnack } from '~/utils/ui';

export type ImportChoice = 'follow' | 'keep';

/** one line per kind of pass that was left out, with the reason */
export function ignoredLines(ignored: IgnoredPasses[]) {
    return ignored.map(({ count, label, reason }) => {
        const text = lc(`ticket_ignored_${reason}`, label ?? '');
        return count > 1 ? `${text} (×${count})` : text;
    });
}

/** what an import did not take, in a dialog: a snack would cut it */
function tell(title: string, lines: string[]) {
    return lines.length ? alert({ title, message: lines.join('\n'), okButtonText: lc('close') }) : Promise.resolve(showSnack({ message: title }));
}

function summaryOf(plan: ImportPlan, extraPassed = 0) {
    const lines = ignoredLines(plan.ignored);
    const passed = plan.passed + extraPassed;
    if (passed) {
        lines.push(lc('ticket_import_passed', passed));
    }
    return lines;
}

/** Reads the passes of a share or an "open with": shows the trips found with their seats and codes, then keeps the tickets and follows the trains if asked. */
export async function importPasses(passJsons: string[]) {
    try {
        const plan = planImport(passJsons, get(ticketService.legs), Date.now());
        if (!plan.trips.length) {
            const lines = summaryOf(plan);
            await tell(plan.ignored.length || plan.passed ? lc('ticket_import_nothing') : lc('ticket_import_empty'), lines);
            return;
        }
        const resolved = new Map<string, ResolvedTicketLeg>();
        await Promise.all(
            plan.trips
                .flatMap(({ trip }) => trip.legs)
                .map(async (leg) => {
                    resolved.set(leg.key, await resolveTicketLeg(leg));
                })
        );
        // scheduled to have arrived within the day: the live data says whether it did
        const now = Date.now();
        const over = new Set<string>();
        for (const { check, trip } of plan.trips) {
            if (check) {
                const last = trip.legs[trip.legs.length - 1];
                const live = liveArrivalOf(resolved.get(last.key)?.trip);
                if (passedVerdict({ scheduledArrivalMillis: legArrivalOf(last), now, liveArrivalMillis: live, liveUnknown: live === undefined }) === 'drop') {
                    trip.legs.forEach((leg) => over.add(leg.key));
                }
            }
        }
        const trips = plan.trips.filter(({ trip }) => !over.has(trip.legs[0].key));
        const lines = summaryOf(plan, plan.trips.length - trips.length);
        if (!trips.length) {
            await tell(lc('ticket_import_nothing'), lines);
            return;
        }
        const choice: ImportChoice | undefined = await showImportSheet(
            trips.map(({ trip }) => trip),
            resolved,
            lines
        );
        if (!choice) {
            return;
        }
        await keepAndFollow(plan, trips, resolved, over, choice === 'follow');
    } catch (error) {
        showError(error);
    }
}

async function showImportSheet(trips: ReturnType<typeof groupTrips>, resolved: Map<string, ResolvedTicketLeg>, lines: string[]) {
    const PassImportSheet = (await import('~/features/trains/tickets/PassImportSheet.svelte')).default;
    return showSettingsSheet({
        view: PassImportSheet,
        props: { trips, found: Object.fromEntries([...resolved].map(([key, entry]) => [key, !!entry.trip])), ignoredLines: lines, canFollow: trainFollowSupported },
        detents: ['content'],
        skipCollapsedState: undefined,
        dismissOnBackgroundTap: true,
        trackingScrollView: 'scrollView'
    }) as Promise<ImportChoice | undefined>;
}

/** Follows the trains of a trip that were found in the live data. `missing`: none was. */
async function followTrip(trip: TicketTrip, found: (ResolvedTicketLeg | undefined)[]): Promise<'followed' | 'full' | 'missing'> {
    const itinerary = followableItinerary(found.map((entry) => entry?.itinerary));
    if (!itinerary) {
        return 'missing';
    }
    const realtime = Object.fromEntries(found.flatMap((entry) => (entry?.trip?.tripId ? [[entry.trip.tripId, realtimeSourceOf(entry.leg.operator)]] : [])));
    const result = await trainFollowService.followItinerary(itinerary, tripTitle(trip), realtime);
    return result === 'full' ? 'full' : 'followed';
}

async function keepAndFollow(plan: ImportPlan, trips: ImportPlan['trips'], resolved: Map<string, ResolvedTicketLeg>, over: Set<string>, follow: boolean) {
    const withTripId = (leg: TicketLeg): TicketLeg => ({ ...leg, tripId: resolved.get(leg.key)?.trip?.tripId ?? leg.tripId });
    ticketService.save(plan.legs.filter((leg) => !over.has(leg.key)).map(withTripId));
    if (!follow) {
        showSnack({ message: lc('ticket_import_kept', trips.length) });
        return;
    }
    let followed = 0;
    for (const { trip } of trips) {
        const result = await followTrip(
            trip,
            trip.legs.map((leg) => resolved.get(leg.key))
        );
        if (result === 'full') {
            showSnack({ message: lc('train_follow_limit') });
            return;
        }
        followed += result === 'followed' ? 1 : 0;
    }
    showSnack({ message: followed ? lc('ticket_import_followed', followed) : lc('ticket_import_kept_not_found') });
}

/** Follows the trains of a trip whose tickets are kept: the live data is looked up again, a train may have appeared since. */
export async function followTicketTrip(trip: TicketTrip) {
    try {
        const resolved = await Promise.all(trip.legs.map(resolveTicketLeg));
        const known = new Map(trip.legs.map((leg, index) => [leg.key, resolved[index].trip?.tripId]));
        ticketService.save(get(ticketService.legs).map((leg) => (known.get(leg.key) ? { ...leg, tripId: known.get(leg.key) } : leg)));
        const result = await followTrip(trip, resolved);
        showSnack({ message: lc(result === 'followed' ? 'ticket_import_followed' : result === 'full' ? 'train_follow_limit' : 'ticket_import_kept_not_found', 1) });
    } catch (error) {
        showError(error);
    }
}

/** The file button of the Following list: passes picked from the files of the phone, as if they had been shared. */
export async function pickPassFiles() {
    try {
        const result = await openFilePicker({
            mimeTypes: ['application/vnd.apple.pkpass', 'application/vnd.apple.pkpasses', 'application/zip', 'application/octet-stream'],
            multipleSelection: true,
            pickerMode: 0
        });
        if (result?.files?.length) {
            const json = akylas.alpi.maps.transit.TicketImport.readPasses(Utils.android.getApplicationContext(), result.files);
            await importPasses(JSON.parse(json));
        }
    } catch (error) {
        showError(error);
    }
}
