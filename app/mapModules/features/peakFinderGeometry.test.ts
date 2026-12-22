import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CameraFieldOfView, CameraPreviewInfo, LensDistortion } from '~/utils/cameraFov';
import { arGeometry, effectiveZoom, setArPreview, undistort } from './peakFinderGeometry';
import { session } from './peakFinderSession';

const stores = vi.hoisted(() => ({ lens: null as CameraFieldOfView | null }));

vi.mock('~/utils/cameraFov', () => ({ cameraFieldOfView: () => stores.lens }));
vi.mock('~/stores/terrainStore', async () => {
    const { writable } = await import('svelte/store');
    return {
        peakFinderArActive: writable(false),
        peakFinderFlyZoom: writable(13),
        peakFinderLensCorrection: writable(true),
        peakFinderMaxFieldOfView: writable(0),
        peakFinderLook: writable('relief'),
        peakFinderRealisticViewDistance: writable(0),
        peakFinderViewDistanceMetres: writable(0)
    };
});

const { get } = await import('svelte/store');
const terrainStore = await import('~/stores/terrainStore');

const TO_RADIANS = Math.PI / 180;
const NO_DISTORTION: LensDistortion = { k1: 0, k2: 0, k3: 0, p1: 0, p2: 0, centerX: 0, centerY: 0 };
const lens = (horizontal: number, aspect = 4 / 3, distortion: LensDistortion | null = null): CameraFieldOfView => ({ horizontal, aspect, distortion });
const preview = (overrides: Partial<CameraPreviewInfo> = {}): CameraPreviewInfo => ({ width: 4000, height: 3000, rotation: 0, stretch: 'aspectFill', zoomRatio: 1, ...overrides });

beforeEach(() => {
    stores.lens = lens(60);
    setArPreview(null);
    terrainStore.peakFinderArActive.set(true);
    terrainStore.peakFinderLensCorrection.set(true);
    terrainStore.peakFinderMaxFieldOfView.set(0);
    terrainStore.peakFinderFlyZoom.set(13);
    session.panoramaView = null;
});

describe('undistort', () => {
    it('leaves a point alone without distortion', () => {
        expect(undistort([0.3, -0.2], NO_DISTORTION)).toEqual([0.3, -0.2]);
    });

    it('inverts the Brown-Conrady warp', () => {
        const distortion: LensDistortion = { ...NO_DISTORTION, k1: -0.2, k2: 0.05, p1: 0.01, p2: -0.01 };
        const [x, y] = [0.4, -0.3];
        const radiusSquared = x * x + y * y;
        const radial = 1 + radiusSquared * (distortion.k1 + radiusSquared * distortion.k2);
        const distorted: [number, number] = [
            x * radial + 2 * distortion.p1 * x * y + distortion.p2 * (radiusSquared + 2 * x * x),
            y * radial + distortion.p1 * (radiusSquared + 2 * y * y) + 2 * distortion.p2 * x * y
        ];
        const [undistortedX, undistortedY] = undistort(distorted, distortion);
        expect(undistortedX).toBeCloseTo(x, 3);
        expect(undistortedY).toBeCloseTo(y, 3);
    });
});

describe('arGeometry', () => {
    it('is null outside AR', () => {
        terrainStore.peakFinderArActive.set(false);
        expect(arGeometry(16 / 9)).toBeNull();
    });

    it('is null without a lens', () => {
        stores.lens = null;
        expect(arGeometry(16 / 9)).toBeNull();
    });

    it('shows the lens field when the view has the stream aspect', () => {
        const geometry = arGeometry(4 / 3);
        expect(geometry.rotated).toBe(false);
        expect(geometry.screenTan[0]).toBeCloseTo(Math.tan(30 * TO_RADIANS), 6);
        expect(geometry.screenTan[1]).toBeCloseTo(Math.tan(30 * TO_RADIANS) / (4 / 3), 6);
        expect(geometry.renderTan).toEqual(geometry.screenTan);
        expect(geometry.distortion).toBeNull();
    });

    it('crops a wider view vertically when the preview covers it', () => {
        setArPreview({ getPreviewInfo: () => preview() });
        const geometry = arGeometry(2);
        expect(geometry.screenTan[0]).toBeCloseTo(Math.tan(30 * TO_RADIANS), 6);
        expect(geometry.screenTan[1]).toBeCloseTo(Math.tan(30 * TO_RADIANS) / 2, 6);
    });

    it('keeps the whole stream, letterboxed, when the preview contains it', () => {
        setArPreview({ getPreviewInfo: () => preview({ stretch: 'aspectFit' }) });
        const geometry = arGeometry(2);
        expect(geometry.screenTan[1]).toBeCloseTo(Math.tan(30 * TO_RADIANS) / (4 / 3), 6);
        expect(geometry.screenTan[0]).toBeCloseTo((Math.tan(30 * TO_RADIANS) * 2) / (4 / 3), 6);
    });

    it('narrows the field by the preview zoom', () => {
        setArPreview({ getPreviewInfo: () => preview({ zoomRatio: 2 }) });
        expect(arGeometry(4 / 3).screenTan[0]).toBeCloseTo(Math.tan(30 * TO_RADIANS) / 2, 6);
    });

    it('turns the stream a quarter when the preview is rotated, or the view is portrait', () => {
        setArPreview({ getPreviewInfo: () => preview({ rotation: 90 }) });
        expect(arGeometry(3 / 4).rotated).toBe(true);
        setArPreview(null);
        expect(arGeometry(0.5).rotated).toBe(true);
        expect(arGeometry(2).rotated).toBe(false);
    });

    it('renders wider than it shows for a barrel lens, and only when the correction is on', () => {
        stores.lens = lens(60, 4 / 3, { ...NO_DISTORTION, k1: 0.2 });
        const corrected = arGeometry(4 / 3);
        expect(corrected.distortion).not.toBeNull();
        expect(corrected.renderTan[0]).toBeGreaterThan(corrected.screenTan[0]);
        terrainStore.peakFinderLensCorrection.set(false);
        expect(arGeometry(4 / 3).distortion).toBeNull();
    });
});

describe('effectiveZoom', () => {
    const viewOf = (width: number, height: number) => ({ getMeasuredWidth: () => width, getMeasuredHeight: () => height }) as never;

    it('is the fly zoom while the view is not measured', () => {
        expect(effectiveZoom()).toBe(13);
    });

    it('is the fly zoom when the field is the SDK default', () => {
        terrainStore.peakFinderArActive.set(false);
        terrainStore.peakFinderMaxFieldOfView.set(170);
        session.panoramaView = viewOf(1000, 1000);
        expect(effectiveZoom()).toBeCloseTo(13, 6);
    });

    it('moves the camera back, by log2 of the tangent ratio, when the field is capped', () => {
        terrainStore.peakFinderArActive.set(false);
        terrainStore.peakFinderMaxFieldOfView.set(60);
        session.panoramaView = viewOf(1000, 1000);
        expect(effectiveZoom()).toBeCloseTo(13 + Math.log2(Math.tan(35 * TO_RADIANS) / Math.tan(30 * TO_RADIANS)), 6);
        expect(get(terrainStore.peakFinderFlyZoom)).toBe(13);
    });
});
