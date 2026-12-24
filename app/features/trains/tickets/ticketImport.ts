import { alert } from '@nativescript-community/ui-dialogs';
import { DismissReasons } from '@nativescript-community/ui-snackbar';
import { openFilePicker } from '@nativescript-community/ui-document-picker';
import { Utils } from '@nativescript/core';
import { showError } from '@shared/utils/showError';
import { get } from 'svelte/store';
import { showSettingsSheet } from '~/components/ui/sheetOptions';
import { type IgnoredPasses, type ImportPlan, planImport } from '~/features/trains/tickets/importPlan';
import { type TripEntry, followArmAt, isFar, tripKeyOf } from '~/features/trains/tickets/importSelection';
import { realtimeSourceOf } from '~/features/trains/tickets/operators';
import { type TicketLeg, type TicketTrip, legArrivalOf, tripTitle } from '~/features/trains/tickets/ticketLegs';
import { type ResolvedTicketLeg, followableItinerary, liveArrivalOf, resolveTicketLeg } from '~/features/trains/tickets/ticketResolve';
import { ticketService } from '~/features/trains/tickets/ticketService';
import { passedVerdict } from '~/features/trains/tickets/ticketLifecycle';
import { trainFollowService } from '~/features/trains/TrainFollowService';
import { itineraryFollowId } from '~/features/trains/trainFollow';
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

/** Follows the trains of a trip that were found in the live data. `missing`: none was. */
async function followTrip(trip: TicketTrip, found: (ResolvedTicketLeg | undefined)[]): Promise<{ result: 'followed' | 'full' | 'missing'; followId?: string }> {
    const itinerary = followableItinerary(found.map((entry) => entry?.itinerary));
    if (!itinerary) {
        return { result: 'missing' };
    }
    const realtime = Object.fromEntries(found.flatMap((entry) => (entry?.trip?.tripId ? [[entry.trip.tripId, realtimeSourceOf(entry.leg.operator)]] : [])));
    const result = await trainFollowService.followItinerary(itinerary, tripTitle(trip), realtime);
    return { result: result === 'full' ? 'full' : 'followed', followId: itineraryFollowId(itinerary) };
}

interface ImportSheetResult {
    choice: ImportChoice;
    selected: string[];
}

/** Reads the passes of a share or an "open with": shows the trips found with their seats and codes, then keeps the tickets of the ticked trips and follows their trains if asked. */
export async function importPasses(passJsons: string[]) {
    try {
        const plan = planImport(passJsons, get(ticketService.legs), Date.now());
        const leftOutLine = (count: number) => (count ? [lc('ticket_import_passed', count)] : []);
        if (!plan.trips.length) {
            await tell(plan.ignored.length || plan.passed ? lc('ticket_import_nothing') : lc('ticket_import_empty'), [...ignoredLines(plan.ignored), ...leftOutLine(plan.passed)]);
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
        const upcoming = plan.trips.filter(({ trip }) => !over.has(tripKeyOf(trip)) && !over.has(trip.legs[0].key));
        const leftOut = [...plan.leftOut, ...plan.trips.filter(({ trip }) => over.has(trip.legs[0].key)).map(({ trip }) => trip)];
        const entries: TripEntry[] = upcoming.map(({ existing, trip }) => ({ existing, trip, found: trip.legs.map((leg) => !!resolved.get(leg.key)?.trip) }));
        if (!entries.length) {
            await tell(lc('ticket_import_nothing'), [...ignoredLines(plan.ignored), ...leftOutLine(leftOut.length)]);
            return;
        }
        const answer = await showImportSheet(entries, plan.passCount, leftOut, ignoredLines(plan.ignored), leftOutLine(leftOut.length));
        if (answer) {
            await keepAndFollow(plan, entries, resolved, over, answer);
        }
    } catch (error) {
        showError(error);
    }
}

/** One trip: the sheet of a single trip. Several: the list of them with ticks. */
async function showImportSheet(entries: TripEntry[], passCount: number, leftOut: TicketTrip[], ignored: string[], leftOutLines: string[]): Promise<ImportSheetResult | undefined> {
    const options = { detents: ['content'] as ['content'], skipCollapsedState: undefined, dismissOnBackgroundTap: true, trackingScrollView: 'scrollView' };
    if (entries.length === 1) {
        const PassImportSheet = (await import('~/features/trains/tickets/PassImportSheet.svelte')).default;
        const choice = (await showSettingsSheet({ view: PassImportSheet, props: { entries, ignoredLines: [...ignored, ...leftOutLines], canFollow: trainFollowSupported }, ...options })) as
            | ImportChoice
            | undefined;
        return choice && { choice, selected: [tripKeyOf(entries[0].trip)] };
    }
    const PassImportList = (await import('~/features/trains/tickets/PassImportList.svelte')).default;
    return (await showSettingsSheet({ view: PassImportList, props: { entries, passCount, leftOut, ignoredLines: ignored, canFollow: trainFollowSupported }, ...options })) as
        | ImportSheetResult
        | undefined;
}

async function keepAndFollow(plan: ImportPlan, entries: TripEntry[], resolved: Map<string, ResolvedTicketLeg>, over: Set<string>, { choice, selected }: ImportSheetResult) {
    const now = Date.now();
    const previous = get(ticketService.legs);
    const ticked = entries.filter(({ trip }) => selected.includes(tripKeyOf(trip)));
    const follow = choice === 'follow';
    // the tickets of a trip that is not ticked are not imported: what was stored of it stays as it was
    const unticked = new Set(entries.filter(({ trip }) => !selected.includes(tripKeyOf(trip))).flatMap(({ trip }) => trip.legs.map((leg) => leg.key)));
    const armedKeys = new Map(ticked.filter(({ trip }) => follow && isFar(trip, now)).flatMap(({ trip }) => trip.legs.map((leg) => [leg.key, followArmAt(trip)] as const)));
    // keeping the tickets only cancels a follow that was waiting for the day before
    const tickedKeys = new Set(ticked.flatMap(({ trip }) => trip.legs.map((leg) => leg.key)));
    const withTripId = (leg: TicketLeg): TicketLeg => ({
        ...leg,
        tripId: resolved.get(leg.key)?.trip?.tripId ?? leg.tripId,
        ...(armedKeys.has(leg.key) ? { followAtMillis: armedKeys.get(leg.key) } : tickedKeys.has(leg.key) ? { followAtMillis: undefined } : {})
    });
    const imported = plan.legs.filter((leg) => !over.has(leg.key) && !unticked.has(leg.key)).map(withTripId);
    const restored = previous.filter((leg) => unticked.has(leg.key));
    ticketService.save([...imported, ...restored].sort((first, second) => first.departureMillis - second.departureMillis));
    const followIds: string[] = [];
    let followed = 0;
    for (const { trip } of ticked) {
        if (!follow) {
            continue;
        }
        if (isFar(trip, now)) {
            // asked for now, started the day before: the follow is armed (`ticketArming.ts`)
            followed++;
            continue;
        }
        const { followId, result } = await followTrip(
            trip,
            trip.legs.map((leg) => resolved.get(leg.key))
        );
        if (result === 'full') {
            showSnack({ message: lc('train_follow_limit') });
            break;
        }
        if (result === 'followed') {
            followed++;
            followIds.push(followId);
        }
    }
    const kept = ticked.length - followed;
    const parts = [
        followed ? lc(followed === 1 ? 'ticket_done_followed_one' : 'ticket_done_followed_n', followed) : '',
        kept ? lc(kept === 1 ? 'ticket_done_kept_one' : 'ticket_done_kept_n', kept) : ''
    ].filter(Boolean);
    // the whole import goes with Undo: its tickets and the follows it made
    showSnack({ message: parts.join(' · ') || lc('ticket_import_kept_not_found'), actionText: lc('undo'), hideDelay: 8000 }).then((snack) => {
        if (snack?.reason === DismissReasons.ACTION) {
            followIds.forEach((id) => trainFollowService.unfollow(id));
            ticketService.save(previous);
        }
    });
}

/** Follows the trains of a trip whose tickets are kept: the live data is looked up again, a train may have appeared since. */
export async function followTicketTrip(trip: TicketTrip) {
    try {
        const resolved = await Promise.all(trip.legs.map(resolveTicketLeg));
        const known = new Map(trip.legs.map((leg, index) => [leg.key, resolved[index].trip?.tripId]));
        ticketService.save(get(ticketService.legs).map((leg) => (known.get(leg.key) ? { ...leg, tripId: known.get(leg.key) } : leg)));
        const { result } = await followTrip(trip, resolved);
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
