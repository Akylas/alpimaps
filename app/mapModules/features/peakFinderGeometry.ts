import { get } from 'svelte/store';
import { session } from '~/mapModules/features/peakFinderSession';
import { peakFinderArActive, peakFinderFlyZoom, peakFinderLensCorrection, peakFinderMaxFieldOfView } from '~/stores/terrainStore';
import { type CameraFieldOfView, type CameraPreviewInfo, type LensDistortion, type PreviewGeometrySource, cameraFieldOfView } from '~/utils/cameraFov';

/** Handed over from `Map.svelte`: only the view owning the session can report the preview geometry. */
let arPreview: PreviewGeometrySource = null;

export function setArPreview(preview: PreviewGeometrySource) {
    arPreview = preview;
}

/** The SDK's own vertical field of view, which is the widest this mode ever asks for. */
const DEFAULT_FIELD_OF_VIEW_Y = 70;

export const TO_RADIANS = Math.PI / 180;
export const TO_DEGREES = 180 / Math.PI;

/**
 * The SDK takes only the vertical field and derives the horizontal from the aspect (`ViewState.cpp`), so a
 * horizontal half-angle H becomes atan(tan(H) / aspect). Outside AR it is a cap: min with the SDK default.
 */
function fieldOfViewY(viewAspect: number): number {
    const matched = arGeometry(viewAspect);
    if (matched) {
        return 2 * Math.atan(matched.renderTan[1]) * TO_DEGREES;
    }
    const preference = get(peakFinderMaxFieldOfView);
    const horizontal = preference > 0 ? Math.max(10, Math.min(170, preference)) : cameraHorizontalField();
    const halfHorizontal = (horizontal / 2) * TO_RADIANS;
    return Math.min(DEFAULT_FIELD_OF_VIEW_Y, 2 * Math.atan(Math.tan(halfHorizontal) / viewAspect) * TO_DEGREES);
}

/** Memoised: reading it enumerates the device's cameras, and a lens does not change. */
let cameraLens: CameraFieldOfView | null | undefined;

function cameraHorizontalField(): number {
    if (cameraLens === undefined) {
        cameraLens = cameraFieldOfView();
    }
    return cameraLens?.horizontal > 0 ? cameraLens.horizontal : DEFAULT_FIELD_OF_VIEW_Y;
}

function arPreviewInfo(): CameraPreviewInfo | null {
    // `getPreviewInfo` is newer than the resolved ui-cameraview: without it `arGeometry` falls back to the
    // sensor aspect and zoom 1 (the preview pins pinch zoom off).
    if (typeof arPreview?.getPreviewInfo !== 'function') {
        return null;
    }
    try {
        return arPreview.getPreviewInfo();
    } catch (error) {
        DEV_LOG && console.log('peakFinder: no preview geometry', error);
        return null;
    }
}

export interface ArGeometry {
    /** Half-field tangents of what the preview SHOWS, (horizontal, vertical), in view orientation. */
    screenTan: [number, number];
    /** ...and of what has to be RENDERED so the lens warp has something to read at the corners. */
    renderTan: [number, number];
    /** Whether the view is a quarter turn from the camera's landscape frame. */
    rotated: boolean;
    distortion: LensDistortion | null;
}

/** Brown-Conrady inverse; must match the shader's loop exactly or the warp does not cancel. */
export function undistort(point: [number, number], distortion: LensDistortion): [number, number] {
    const target: [number, number] = [point[0] - distortion.centerX, point[1] - distortion.centerY];
    let ideal: [number, number] = [target[0], target[1]];
    for (let iteration = 0; iteration < 3; iteration++) {
        const radiusSquared = ideal[0] * ideal[0] + ideal[1] * ideal[1];
        const radial = 1 + radiusSquared * (distortion.k1 + radiusSquared * (distortion.k2 + radiusSquared * distortion.k3));
        const tangentialX = 2 * distortion.p1 * ideal[0] * ideal[1] + distortion.p2 * (radiusSquared + 2 * ideal[0] * ideal[0]);
        const tangentialY = distortion.p1 * (radiusSquared + 2 * ideal[1] * ideal[1]) + 2 * distortion.p2 * ideal[0] * ideal[1];
        ideal = [(target[0] - tangentialX) / Math.max(radial, 0.1), (target[1] - tangentialY) / Math.max(radial, 0.1)];
    }
    return [ideal[0] + distortion.centerX, ideal[1] + distortion.centerY];
}

/**
 * Matches the field VISIBLE on screen (after the preview's rotation and cover/contain crop, all read from
 * `getPreviewInfo`), plus a wider render field so the lens warp has pixels at the corners.
 * Not capped by `peakFinderMaxFieldOfView`: in AR the field is a measurement.
 */
export function arGeometry(viewAspect: number): ArGeometry | null {
    if (!get(peakFinderArActive)) {
        return null;
    }
    const lens = cameraFieldOfView();
    if (!lens) {
        return null;
    }
    const preview = arPreviewInfo();
    // The lens's field is the UNZOOMED one; a zoom of Z narrows the tangent by Z.
    const zoom = preview?.zoomRatio > 0 ? preview.zoomRatio : 1;
    const tanHalfWide = Math.tan((lens.horizontal / 2) * TO_RADIANS) / zoom;
    // the stream's aspect, not the sensor's: 16:9 is a vertical crop of a 4:3 sensor
    const frameAspect = preview && preview.width > 0 && preview.height > 0 ? Math.max(preview.width, preview.height) / Math.min(preview.width, preview.height) : lens.aspect;
    const tanHalfNarrow = tanHalfWide / frameAspect;
    const rotated = preview ? preview.rotation === 90 || preview.rotation === 270 : viewAspect < 1;
    const streamTan: [number, number] = rotated ? [tanHalfNarrow, tanHalfWide] : [tanHalfWide, tanHalfNarrow];
    const streamAspect = streamTan[0] / streamTan[1];
    // a contain fit leaves letterbox, and drawing terrain there is intended
    const covers = !preview || (preview.stretch !== 'aspectFit' && preview.stretch !== 'fitCenter' && preview.stretch !== 'fitStart' && preview.stretch !== 'fitEnd');
    const fitScale = covers ? Math.max(viewAspect / streamAspect, 1) : Math.min(viewAspect / streamAspect, 1);
    const screenTan: [number, number] = [(streamTan[0] * viewAspect) / (streamAspect * fitScale), streamTan[1] / fitScale];

    const distortion = get(peakFinderLensCorrection) ? lens.distortion : null;
    if (!distortion) {
        return { screenTan, renderTan: screenTan, rotated, distortion: null };
    }
    // undistort all four corners (the principal point is off-centre) to bound the render surplus;
    // never below 1, a pincushion lens needs no extra
    let scale = 1;
    for (const signX of [-1, 1]) {
        for (const signY of [-1, 1]) {
            const cornerView: [number, number] = [signX * screenTan[0], signY * screenTan[1]];
            const ideal = undistort(rotated ? [cornerView[1], -cornerView[0]] : cornerView, distortion);
            const idealView: [number, number] = rotated ? [-ideal[1], ideal[0]] : ideal;
            scale = Math.max(scale, Math.abs(idealView[0]) / screenTan[0], Math.abs(idealView[1]) / screenTan[1]);
        }
    }
    // ...plus a hair, so the outermost pixel reads inside the render, not its clamped edge
    scale *= 1.005;
    return { screenTan, renderTan: [screenTan[0] * scale, screenTan[1] * scale], rotated, distortion };
}

export function currentFieldOfViewY(): number {
    const width = session.panoramaView?.getMeasuredWidth() ?? 0;
    const height = session.panoramaView?.getMeasuredHeight() ?? 0;
    if (!(width > 0) || !(height > 0)) {
        return DEFAULT_FIELD_OF_VIEW_Y;
    }
    return Math.max(10, fieldOfViewY(width / height));
}

/** `peakFinderFlyZoom` corrected for the field of view; every camera write goes through it. */
export function effectiveZoom(): number {
    return zoomForFieldOfView(currentFieldOfViewY());
}

/**
 * The camera sits at zoom0Distance / 2^zoom and zoom0Distance scales with 1/tan(fovY/2), so a narrower
 * field moves it further. Adding log2 of the ratio keeps it in place: the cap stays a crop.
 */
function zoomForFieldOfView(fovY: number): number {
    const base = get(peakFinderFlyZoom);
    const tanDefault = Math.tan((DEFAULT_FIELD_OF_VIEW_Y / 2) * TO_RADIANS);
    const tanActual = Math.tan((fovY / 2) * TO_RADIANS);
    if (!(tanActual > 0) || !(tanDefault > 0)) {
        return base;
    }
    return base + Math.log2(tanDefault / tanActual);
}
