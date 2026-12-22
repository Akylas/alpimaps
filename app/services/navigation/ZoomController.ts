import { get } from 'svelte/store';
import { getMapContext } from '~/mapModules/MapModule';
import type UserLocationModule from '~/mapModules/UserLocationModule';
import { type MapPos, computeDistanceBetween, fromPosition } from '~/utils/geo';
import {
    navigationAutoZoom,
    navigationLocation,
    navigationZoomDenseManeuverDistance,
    navigationZoomFactor,
    navigationZoomLookAhead,
    navigationZoomManeuverFrameRatio,
    navigationZoomManeuverVisibleDistance,
    navigationZoomMax,
    navigationZoomMaxLookAhead,
    navigationZoomMin,
    navigationZoomMinLookAhead
} from '~/stores/navigationStore';
import { type NavigationProfileTuning, type RouteProgress, computeNavigationLookAhead } from '~/utils/navigation';
import type { ValhallaProfile } from '~/utils/routing';
import { type LegFrame, legFrameRequirement, zoomToFrameMeters } from './zoomFraming';

const TAG = '[NavigationService]';

/** ignore zoom changes smaller than this so the camera does not hunt */
const ZOOM_MIN_DELTA = 0.25;
/** zooming out must hold for this many fixes: otherwise the view pops out the instant a turn completes */
const ZOOM_OUT_HOLD_FIXES = 3;

/** what the navigation knows, read when a zoom is computed */
export interface ZoomContext {
    /** median of the last speeds, m/s */
    speed: number;
    /** the polyline the progress is measured against */
    positions: MapPos[];
    /** heading of the last fix, -1 when it had none */
    bearing: number;
    tuning: NavigationProfileTuning;
    profile: ValhallaProfile;
    userLocationModule: UserLocationModule;
}

/** Picks the zoom that keeps the road ahead in frame, and hands it to the user location when it is worth a move. */
export class ZoomController {
    private currentZoom = 0;
    private zoomOutHoldCount = 0;

    constructor(private readonly context: () => ZoomContext) {}

    reset() {
        this.currentZoom = 0;
        this.zoomOutHoldCount = 0;
    }

    /** forgets the zoom outs seen so far: a resume starts over */
    resetHold() {
        this.zoomOutHoldCount = 0;
    }

    update(progress: RouteProgress) {
        if (!get(navigationAutoZoom)) {
            DEV_LOG && console.log(TAG, 'zoom: auto zoom disabled');
            return;
        }
        const context = this.context();
        const { speed } = context;
        // off route the maneuver distances describe a point the user is walking away from: let the
        // speed alone decide how much road to frame until they are back on it
        const onRoute = progress.stale ? { onPathIndex: progress.onPathIndex } : progress;
        const lookAhead = this.computeLookAhead(onRoute, speed, context.tuning);
        const legFrame = this.legFrameFor(onRoute, context);
        const zoom = this.zoomToFrame(lookAhead, legFrame);
        if (zoom === null) {
            DEV_LOG && console.log(TAG, 'zoom: could not measure the map', lookAhead);
            return;
        }
        const target = Math.min(Math.max(zoom, get(navigationZoomMin)), get(navigationZoomMax));
        const current = this.currentZoom || getMapContext().getMap()?.camera().zoom() || target;
        const delta = target - current;
        DEV_LOG &&
            console.log(
                TAG,
                'zoom',
                JSON.stringify({
                    speed: Math.round(speed * 10) / 10,
                    profile: context.profile,
                    toNext: Math.round(progress.distanceToNextInstruction),
                    toFollowing: Math.round(progress.distanceToFollowingInstruction),
                    lookAhead: Math.round(lookAhead),
                    legForward: legFrame ? Math.round(legFrame.forward) : null,
                    legLateral: legFrame ? Math.round(legFrame.lateral) : null,
                    raw: Math.round(zoom * 100) / 100,
                    target: Math.round(target * 100) / 100,
                    current: Math.round(current * 100) / 100,
                    delta: Math.round(delta * 100) / 100,
                    following: context.userLocationModule?.userFollow
                })
            );
        if (Math.abs(delta) < ZOOM_MIN_DELTA) {
            this.zoomOutHoldCount = 0;
            return;
        }
        if (delta < 0 && ++this.zoomOutHoldCount < ZOOM_OUT_HOLD_FIXES) {
            DEV_LOG && console.log(TAG, 'zoom: holding zoom out', this.zoomOutHoldCount, '/', ZOOM_OUT_HOLD_FIXES);
            return;
        }
        this.zoomOutHoldCount = 0;
        this.currentZoom = target;
        const { userLocationModule } = context;
        if (userLocationModule) {
            DEV_LOG && console.log(TAG, 'zoom: applying', target);
            userLocationModule.navigationZoom = target;
        }
    }

    /** The framed distance, with every distance setting scaled to how the route is travelled. */
    private computeLookAhead(progress: RouteProgress, speed: number, tuning: NavigationProfileTuning) {
        const distanceFactor = tuning.distance;
        return computeNavigationLookAhead({
            speed,
            distanceToNextInstruction: progress.distanceToNextInstruction,
            distanceToFollowingInstruction: progress.distanceToFollowingInstruction,
            lookAheadSeconds: get(navigationZoomLookAhead),
            // a time based look ahead already follows the speed, so the profile only scales distances
            denseManeuverDistance: get(navigationZoomDenseManeuverDistance) * distanceFactor,
            maneuverVisibleDistance: get(navigationZoomManeuverVisibleDistance) * distanceFactor,
            minLookAhead: get(navigationZoomMinLookAhead) * distanceFactor,
            maxLookAhead: get(navigationZoomMaxLookAhead) * distanceFactor,
            maneuverFrameRatio: get(navigationZoomManeuverFrameRatio),
            zoomFactor: get(navigationZoomFactor)
        });
    }

    private legFrameFor(progress: RouteProgress, { speed, positions, bearing, tuning }: ZoomContext) {
        return legFrameRequirement({ progress, speed, positions, location: get(navigationLocation), bearing, tuning });
    }

    // measures what the map shows rather than modelling the screen (density/tile size independent)
    private zoomToFrame(lookAheadMeters: number, legFrame: LegFrame) {
        const map = getMapContext().getMap();
        if (!map || !(lookAheadMeters > 0)) {
            return null;
        }
        const { height, width } = map.size();
        if (!width || !height) {
            return null;
        }
        const camera = map.camera();
        const y = height / 2;
        // measured horizontally at mid screen, where the navigation tilt distorts the least
        const left = fromPosition(camera.screenToMap(width * 0.25, y));
        const right = fromPosition(camera.screenToMap(width * 0.75, y));
        const metersPerScreenWidth = computeDistanceBetween(left, right) * 2;
        if (!(metersPerScreenWidth > 0)) {
            return null;
        }
        return zoomToFrameMeters({ lookAheadMeters, legFrame, currentZoom: camera.zoom(), metersPerScreenWidth, aspect: height / width });
    }
}
