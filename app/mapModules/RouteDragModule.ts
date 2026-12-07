import type { MassifLayer, MassifMap, MassifSource } from '@nativescript-community/ui-massifmaps/api';
import { showError } from '@shared/utils/showError';
import { ApplicationSettings, type GestureEventDataWithState, GestureStateTypes, type TouchGestureEventData, Utils } from '@nativescript/core';
import type { Feature } from 'geojson';
import { writable } from 'svelte/store';
import { formatDistance, formatDuration } from '~/helpers/formatter';
import { lc } from '~/helpers/locale';
import { isEInk } from '~/helpers/theme';
import MapModule, { getMapContext } from '~/mapModules/MapModule';
import { registerMapModule } from '~/mapModules/registry';
import { packageService } from '~/services/PackageService';
import { DEFAULT_VALHALLA_ONLINE_URL, SETTINGS_VALHALLA_ONLINE_URL } from '~/utils/constants';
import { type MapPos, computeDistanceBetween, fromPosition, toPosition } from '~/utils/geo';
import {
    type ComputeState,
    type DragEngine,
    type DragMode,
    LIVE_MAX_ESTIMATE_MS,
    MIN_INTERVAL_MS,
    birdEstimate,
    chooseDragMode,
    isDefaultServer,
    nextComputeStep,
    updateEwma
} from '~/utils/routeDragPolicy';
import { hitTestRoute, insertionIndexAt, waypointPolylineIndices } from '~/mapModules/features/routeWaypoint';
import type { ValhallaProfile } from '~/utils/routing';

const mapContext = getMapContext();

/** dp. Moved less than this, a release is a tap */
const MIN_DRAG_DP = 12;
/** m. A drop this close to a neighbour waypoint adds nothing */
const MIN_NEIGHBOUR_METERS = 15;
/** dp. Hit tolerance around the line: a finger is less exact than the click radius */
const MIN_HIT_DP = 20;
/** dp. Android. The finger moved more than this since it came down */
const MOVE_SLOP_DP = 6;
/** ms. A touch on the line must rest this long before it drags: moving sooner pans the map. Under the SDK's long click (500 ms) */
const HOLD_MS = 300;
/** ms. Gate calls closer than this belong to the same touch */
const SAME_TOUCH_MS = 250;
/** Live previews slower than this share of the limit twice in a row fall back to bird lines */
const SLOW_FACTOR = 1.5;
const MAX_SLOW_COMPUTES = 2;
const MAX_FAILED_COMPUTES = 2;

export interface RouteDragRoute {
    /** the route feature's id: a preview line with it gets the selected look */
    id: string | number;
    positions: MapPos[];
    waypoints: MapPos[];
    profile: ValhallaProfile;
    costingOptions: unknown;
    totalDistance: number;
    totalTime: number;
    /** false when alternatives are displayed */
    singleRoute: boolean;
}

export interface RouteDragHost {
    /** The route a drag may start on, null when there is none right now (computing, hidden panel...). */
    getRoute(): RouteDragRoute | null;
    /** The displayed route steps back so the preview reads as what replaces it. */
    setRouteDimmed(dimmed: boolean): void;
    /** Adds the waypoint at the splice `index` and recomputes through it; resolves when the new route is shown. */
    commit(index: number, position: MapPos): Promise<unknown>;
}

export interface RouteDragState {
    /** dp, in the map */
    x: number;
    y: number;
    title?: string;
    subtitle?: string;
}

/** What the overlay draws, null when no drag runs. */
export const routeDragState = writable<RouteDragState | null>(null);

type PanEvent = GestureEventDataWithState & { extraData: { x: number; y: number; numberOfPointers: number } };

function isPanEvent(event: GestureEventDataWithState): event is PanEvent {
    return 'extraData' in event;
}

interface GateExtraData {
    positions?: number[];
    numberOfPointers: number;
}

interface Candidate {
    route: RouteDragRoute;
    segment: number;
}

interface Session {
    route: RouteDragRoute;
    mode: DragMode;
    /** splice index of the new waypoint */
    index: number;
    previous: MapPos;
    next: MapPos;
    legMeters: number;
    legCrowMeters: number;
    startX: number;
    startY: number;
    target: MapPos;
    source: MassifSource<'massif::GeoJSONVectorTileDataSource'>;
    layer: MassifLayer<'massif::VectorTileLayer'>;
    compute: ComputeState;
    /** ms. A live compute slower than this counts against live mode */
    slowMs: number;
    timer?: ReturnType<typeof setTimeout>;
    slowComputes: number;
    failedComputes: number;
    /** The straight lines to the neighbours are on the preview layer */
    birdDrawn: boolean;
    /** dp. Where the finger is */
    lastX: number;
    lastY: number;
}

function lineFeature(id: string | number, positions: MapPos[], properties: object = {}): Feature {
    return { type: 'Feature', id, properties: { id, ...properties }, geometry: { type: 'LineString', coordinates: positions.map(toPosition) } };
}

function signed(text: string, value: number) {
    return (value < 0 ? '-' : '+') + text;
}

function pathMeters(positions: MapPos[], from: number, to: number) {
    let meters = 0;
    for (let index = from; index < to; index++) {
        meters += computeDistanceBetween(positions[index], positions[index + 1]);
    }
    return meters;
}

/**
 * Press the computed route and drag: a waypoint lands where the finger is released, on the leg that was grabbed.
 * The map view's pan gesture only starts on the line, so the SDK's own pan never competes with it. A short leg is
 * recomputed live (`live`), a long or costly one is drawn as straight lines and computed on release (`bird`).
 */
export default class RouteDragModule extends MapModule {
    private host: RouteDragHost;
    private session: Session;
    private candidate: Candidate;
    private lastGate = { at: 0, candidate: null as Candidate };
    /** The map is held still: its user input is off */
    private mapHeld = false;
    /** Android. Where the finger came down */
    private touchStart: { x: number; y: number };
    private lastCompute: { ms: number; spanMeters: number };
    private attached = false;
    /** The touch rested on the line long enough: the next move drags it */
    private armed = false;
    private holdTimer: ReturnType<typeof setTimeout>;

    /** Idempotent: called once the map is there, by whoever owns the route. */
    attach(host: RouteDragHost) {
        this.host = host;
        const view = mapContext.getMapView();
        if (this.attached || !view) {
            return;
        }
        this.attached = true;
        // the Android pan handler of the map view never gets the touch: there the touch events drive the drag
        if (__IOS__) {
            view.panGestureOptions = { minDist: 6, shouldStartGesture: (extra: GateExtraData) => this.shouldStart(extra) };
            view.on('pan', (event: GestureEventDataWithState) => this.onPan(event));
        }
        view.on('touch', (event: TouchGestureEventData) => this.onTouch(event));
    }

    onMapDestroyed() {
        super.onMapDestroyed();
        this.session = null;
        this.attached = false;
        this.armed = false;
        this.mapHeld = false;
        clearTimeout(this.holdTimer);
    }

    // iOS: the pan handler drives the drag, a touch that lifts before it moved steps the route back forward. Android: the touch drives the drag
    private onTouch(event: TouchGestureEventData) {
        if (__ANDROID__) {
            this.onAndroidTouch(event);
        } else if (event.action === 'up') {
            this.disarm();
        }
    }

    private onAndroidTouch(event: TouchGestureEventData) {
        const x = event.getX();
        const y = event.getY();
        if (event.getPointerCount() > 1) {
            clearTimeout(this.holdTimer);
            this.candidate = null;
            this.disarm();
            this.endSession();
            return;
        }
        switch (event.action) {
            case 'down':
                this.touchStart = { x, y };
                this.lastGate.at = 0;
                this.shouldStart({ positions: [x, y], numberOfPointers: 1 });
                break;
            case 'move':
                if (!this.candidate || !this.touchStart) {
                    break;
                }
                if (this.session) {
                    this.move(x, y);
                } else if (Math.hypot(x - this.touchStart.x, y - this.touchStart.y) > MOVE_SLOP_DP) {
                    if (this.armed) {
                        this.startSession(this.candidate, x, y);
                    } else {
                        // moved before the hold: a pan of the map, the SDK has it
                        clearTimeout(this.holdTimer);
                        this.candidate = null;
                    }
                }
                break;
            case 'up':
                if (this.session) {
                    this.release(x, y);
                } else {
                    this.disarm();
                }
                break;
            case 'cancel':
                this.disarm();
                this.endSession();
                break;
        }
    }

    // the SDK takes the touch for a pan whatever a recognizer of ours does with it: its user input is switched off instead
    private holdMap() {
        if (this.map && !this.mapHeld) {
            this.map.set('userInput', false);
            this.mapHeld = true;
        }
    }

    private releaseMap() {
        if (this.mapHeld) {
            this.map?.set('userInput', true);
            this.mapHeld = false;
        }
    }

    private disarm() {
        clearTimeout(this.holdTimer);
        if (this.armed && !this.session) {
            this.host?.setRouteDimmed(false);
            routeDragState.set(null);
            this.releaseMap();
        }
        this.armed = false;
    }

    private arm(x: number, y: number) {
        if (!this.candidate || this.session) {
            return;
        }
        this.armed = true;
        this.holdMap();
        // the route steps back and the grab point shows: the next move drags it
        this.host.setRouteDimmed(true);
        routeDragState.set({ x, y });
    }

    // the SDK's screen positions are pixels, the gesture's are dp: on a Mac the window is scaled, so the view knows the ratio and the screen does not
    private pixelsPerDp() {
        const scale = __IOS__ ? mapContext.getMapView()?.nativeViewProtected?.contentScaleFactor : 0;
        return scale || Utils.layout.getDisplayDensity();
    }

    // the preview layer was built with the old decoder
    vectorTileDecoderChanged() {
        this.endSession();
    }

    private engine(): DragEngine {
        if (packageService.offlineRoutingSearchService()) {
            return 'offline';
        }
        return isDefaultServer(ApplicationSettings.getString(SETTINGS_VALHALLA_ONLINE_URL, DEFAULT_VALHALLA_ONLINE_URL), DEFAULT_VALHALLA_ONLINE_URL) ? 'online-public' : 'online-custom';
    }

    private shouldStart(extra: GateExtraData) {
        const now = Date.now();
        // the gate is asked again on every move until it says yes: a touch that missed the line is not scanned again
        if (now - this.lastGate.at < SAME_TOUCH_MS) {
            this.lastGate.at = now;
            this.candidate = this.lastGate.candidate;
            return !!this.candidate;
        }
        this.disarm();
        this.lastGate = { at: now, candidate: this.findCandidate(extra) };
        this.candidate = this.lastGate.candidate;
        if (this.candidate) {
            const [x, y] = extra.positions;
            this.holdTimer = setTimeout(() => this.arm(x, y), HOLD_MS);
        }
        return !!this.candidate;
    }

    private findCandidate(extra: GateExtraData): Candidate {
        const map = this.map;
        const route = !this.session && map && extra.numberOfPointers === 1 && extra.positions?.length ? this.host?.getRoute() : null;
        if (!route || route.waypoints.length < 2) {
            return null;
        }
        const density = this.pixelsPerDp();
        const camera = map.camera();
        const [x, y] = extra.positions;
        const touched = fromPosition(camera.screenToMap(x * density, y * density));
        const tolerancePx = Math.max(ApplicationSettings.getNumber('route_click_radius', 16), MIN_HIT_DP) * density;
        const toleranceMeters = computeDistanceBetween(touched, fromPosition(camera.screenToMap(x * density + tolerancePx, y * density)));
        // a pin is for moving the waypoint itself, not for adding one next to it
        if (route.waypoints.some((waypoint) => computeDistanceBetween(waypoint, touched) < toleranceMeters)) {
            return null;
        }
        const hit = hitTestRoute(route.positions, touched, toleranceMeters);
        return hit ? { route, segment: hit.segment } : null;
    }

    private onPan(event: GestureEventDataWithState) {
        if (!isPanEvent(event)) {
            return;
        }
        const { numberOfPointers, x, y } = event.extraData;
        switch (event.state) {
            case GestureStateTypes.began:
                // the touch rested long enough and the finger moved: the drag starts where the pan does, not one event later
                if (!this.session && this.candidate && this.armed) {
                    this.startSession(this.candidate, x, y);
                }
                break;
            case GestureStateTypes.changed:
                if (!this.session && this.candidate) {
                    if (this.armed) {
                        this.startSession(this.candidate, x, y);
                    } else {
                        // moved before the hold: a pan of the map, the SDK has it
                        clearTimeout(this.holdTimer);
                        this.candidate = null;
                    }
                }
                if (this.session) {
                    if (numberOfPointers > 1) {
                        this.endSession();
                    } else {
                        this.move(x, y);
                    }
                }
                break;
            case GestureStateTypes.ended:
                this.release(x, y);
                break;
            case GestureStateTypes.cancelled:
                this.disarm();
                this.endSession();
                break;
        }
    }

    private startSession({ route, segment }: Candidate, x: number, y: number) {
        const map = this.map;
        this.armed = false;
        const waypointIndices = waypointPolylineIndices(route.waypoints, route.positions);
        const index = insertionIndexAt(waypointIndices, segment);
        const previous = route.waypoints[index - 1];
        const next = route.waypoints[index];
        const legMeters = pathMeters(route.positions, waypointIndices[index - 1], waypointIndices[index]);
        const engine = this.engine();
        const { estimateMs, mode, reason } = chooseDragMode({
            spanMeters: legMeters,
            routePointCount: route.positions.length,
            profile: route.profile,
            engine,
            lastCompute: this.lastCompute,
            singleRoute: route.singleRoute,
            eInk: isEInk
        });
        DEV_LOG && console.log('routeDrag start', mode, reason, 'estimate', Math.round(estimateMs), 'ms, leg', Math.round(legMeters), 'm, index', index);
        const density = this.pixelsPerDp();
        const target = fromPosition(map.camera().screenToMap(x * density, y * density));
        const features =
            mode === 'live'
                ? [lineFeature(route.id, route.positions.slice(waypointIndices[index - 1], waypointIndices[index] + 1))]
                : [lineFeature('drag-previous', [previous, target]), lineFeature('drag-next', [target, next])];
        const source = map.source('source.directions.drag', { type: 'geojson', defaultLayerBuffer: 0, simplifyTolerance: 2, minZoom: 0, maxZoom: 24 });
        source.createLayer('directions');
        const layer = map.buildLayer(`layer.directions.drag.${mapContext.innerDecoder.handle}`, {
            type: 'vector',
            source: source.id,
            style: mapContext.innerDecoder.id,
            labelRenderOrder: 'VECTOR_TILE_RENDER_ORDER_LAST',
            layerBlendingSpeed: 0,
            labelBlendingSpeed: 0
        });
        source.setGeoJSON(1, { type: 'FeatureCollection', features });
        mapContext.addLayer(layer, 'directions');
        this.host.setRouteDimmed(true);
        this.session = {
            route,
            mode,
            index,
            previous,
            next,
            legMeters,
            legCrowMeters: computeDistanceBetween(previous, next),
            startX: x,
            startY: y,
            target,
            source,
            layer,
            compute: { inFlight: false, pending: null, lastStart: null, ewmaMs: estimateMs, lastFinishedAt: 0, minIntervalMs: MIN_INTERVAL_MS[engine] },
            slowMs: LIVE_MAX_ESTIMATE_MS[engine] * SLOW_FACTOR,
            slowComputes: 0,
            failedComputes: 0,
            birdDrawn: mode === 'bird',
            lastX: x,
            lastY: y
        };
        // the leg starts as the old one: the first update is the first move
        routeDragState.set({ x, y });
    }

    private move(x: number, y: number) {
        const session = this.session;
        const density = this.pixelsPerDp();
        session.target = fromPosition(this.map.camera().screenToMap(x * density, y * density));
        session.lastX = x;
        session.lastY = y;
        // the lines are there at once, the route replaces them once it is computed: a slow server or a phone is not waited for
        this.drawBird(session, x, y);
        if (session.mode === 'live') {
            session.compute.pending = { x, y, position: session.target };
            this.pump(session);
        }
    }

    private hideBird(session: Session) {
        if (session.birdDrawn && session.mode === 'live') {
            session.source.removeFeature(1, 'drag-previous');
            session.source.removeFeature(1, 'drag-next');
            session.birdDrawn = false;
        }
    }

    private drawBird(session: Session, x: number, y: number) {
        const { legCrowMeters, legMeters, next, previous, route, target } = session;
        const toTarget = computeDistanceBetween(previous, target);
        const fromTarget = computeDistanceBetween(target, next);
        const { extraMeters, extraSeconds } = birdEstimate({
            oldLegRouteMeters: legMeters,
            oldLegCrowMeters: legCrowMeters,
            newCrowMeters: toTarget + fromTarget,
            averageSpeedMps: route.totalTime > 0 ? route.totalDistance / route.totalTime : 0
        });
        const previousLine = lineFeature('drag-previous', [previous, target], { class: 'waypointline', text: formatDistance(toTarget) });
        const nextLine = lineFeature('drag-next', [target, next], { class: 'waypointline', text: formatDistance(fromTarget) });
        if (session.birdDrawn) {
            session.source.updateFeature(1, previousLine);
            session.source.updateFeature(1, nextLine);
        } else {
            session.source.addFeature(1, previousLine);
            session.source.addFeature(1, nextLine);
            session.birdDrawn = true;
        }
        routeDragState.set({
            x,
            y,
            title: `≈ ${signed(formatDistance(Math.abs(extraMeters)), extraMeters)} · ≈ ${signed(formatDuration(Math.abs(extraSeconds)), extraSeconds)}`,
            subtitle: session.mode === 'bird' ? lc('route_drag_on_release') : undefined
        });
    }

    private pump(session: Session) {
        clearTimeout(session.timer);
        const step = nextComputeStep(session.compute, Date.now());
        if (step.action === 'wait') {
            session.timer = setTimeout(() => this.pump(session), step.ms);
        } else if (step.action === 'start') {
            this.startCompute(session);
        }
    }

    private startCompute(session: Session) {
        const { compute, next, previous, route } = session;
        const { position, x, y } = compute.pending;
        const startedAt = Date.now();
        compute.inFlight = true;
        compute.lastStart = { at: startedAt, x, y };
        compute.pending = null;
        packageService
            .computeRoute({ points: [previous, position, next], profile: route.profile, costingOptions: route.costingOptions, preview: true })
            .then((result) => this.onComputed(session, Date.now() - startedAt, result.positions, result.totalDistance, result.totalTime))
            .catch((error) => {
                DEV_LOG && console.error('routeDrag preview failed', error);
                session.failedComputes++;
                this.onComputeDone(session, Date.now() - startedAt);
            });
    }

    private onComputed(session: Session, ms: number, positions: MapPos[], totalDistance: number, totalTime: number) {
        DEV_LOG && console.log('routeDrag compute', Math.round(totalDistance), 'm in', ms, 'ms');
        this.lastCompute = { ms, spanMeters: totalDistance };
        if (this.session !== session) {
            return;
        }
        session.failedComputes = 0;
        session.slowComputes = ms > session.slowMs ? session.slowComputes + 1 : 0;
        const { route } = session;
        session.source.updateFeature(1, lineFeature(route.id, positions));
        const extraMeters = totalDistance - session.legMeters;
        const extraSeconds = totalTime - (route.totalDistance > 0 ? (session.legMeters * route.totalTime) / route.totalDistance : 0);
        // nothing newer waits: the route is what is under the finger, the straight lines are not needed
        if (!session.compute.pending) {
            this.hideBird(session);
            routeDragState.update((state) => ({
                ...state,
                title: `${signed(formatDistance(Math.abs(extraMeters)), extraMeters)} · ${signed(formatDuration(Math.abs(extraSeconds)), extraSeconds)}`
            }));
        }
        this.onComputeDone(session, ms);
    }

    private onComputeDone(session: Session, ms: number) {
        if (this.session !== session) {
            return;
        }
        session.compute.inFlight = false;
        session.compute.ewmaMs = updateEwma(session.compute.ewmaMs, ms);
        session.compute.lastFinishedAt = Date.now();
        if (session.slowComputes >= MAX_SLOW_COMPUTES || session.failedComputes >= MAX_FAILED_COMPUTES) {
            DEV_LOG && console.log('routeDrag falls back to bird lines');
            session.mode = 'bird';
            this.drawBird(session, session.lastX, session.lastY);
            return;
        }
        this.pump(session);
    }

    private async release(x: number, y: number) {
        const session = this.session;
        this.candidate = null;
        if (!session) {
            this.disarm();
            return;
        }
        const density = this.pixelsPerDp();
        const { height, left, top, width } = mapContext.getMapViewPort();
        const insideViewPort = x * density >= left && x * density <= left + width && y * density >= top && y * density <= top + height;
        const movedDp = Math.hypot(x - session.startX, y - session.startY);
        if (
            !insideViewPort ||
            movedDp < MIN_DRAG_DP ||
            Math.min(computeDistanceBetween(session.previous, session.target), computeDistanceBetween(session.target, session.next)) < MIN_NEIGHBOUR_METERS
        ) {
            this.endSession();
            return;
        }
        clearTimeout(session.timer);
        routeDragState.update((state) => ({ ...state, title: lc('route_drag_computing'), subtitle: undefined }));
        try {
            await this.host.commit(session.index, session.target);
        } catch (error) {
            showError(error);
        } finally {
            this.endSession(session);
        }
    }

    private endSession(ended = this.session) {
        this.candidate = null;
        if (!ended || ended !== this.session) {
            return;
        }
        this.session = null;
        clearTimeout(ended.timer);
        this.releaseMap();
        this.host.setRouteDimmed(false);
        routeDragState.set(null);
        mapContext.removeLayer(ended.layer, 'directions');
        ended.layer.destroy();
        ended.source.destroy();
    }
}

export function registerRouteDragModule() {
    registerMapModule('routeDrag', new RouteDragModule());
}
