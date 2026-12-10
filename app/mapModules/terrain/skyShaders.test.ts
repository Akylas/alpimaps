import { describe, expect, it, vi } from 'vitest';
import { PANORAMA_SKY_STOPS, panoramaSkyShader, skyAt } from './skyShaders';

vi.mock('@nativescript/core', () => ({
    Color: class {
        argb: number;
        constructor(alpha: number, red: number, green: number, blue: number) {
            this.argb = ((alpha << 24) | (red << 16) | (green << 8) | blue) >>> 0;
        }
    }
}));

function pack([alpha, red, green, blue]: number[]) {
    return ((alpha << 24) | (red << 16) | (green << 8) | blue) >>> 0;
}

describe('skyAt', () => {
    it('is each stop exactly at its altitude', () => {
        for (const stop of PANORAMA_SKY_STOPS) {
            const look = skyAt(stop.altitude);
            expect(look.fog).toBe(pack(stop.fog));
            expect(look.high).toBe(pack(stop.high));
            expect(look.space).toBe(pack(stop.space));
            expect(look.stars).toBeCloseTo(stop.stars);
            expect(look.luminance).toBeCloseTo(stop.luminance);
        }
    });

    it('holds the first stop before it and the last past it', () => {
        const first = PANORAMA_SKY_STOPS[0];
        const last = PANORAMA_SKY_STOPS[PANORAMA_SKY_STOPS.length - 1];
        expect(skyAt(-60).fog).toBe(pack(first.fog));
        expect(skyAt(80).fog).toBe(pack(last.fog));
        expect(skyAt(80).stars).toBe(0);
    });

    it('mixes between two stops', () => {
        const [, from, to] = PANORAMA_SKY_STOPS;
        const middle = skyAt((from.altitude + to.altitude) / 2);
        expect(middle.stars).toBeCloseTo((from.stars + to.stars) / 2);
        expect(middle.luminance).toBeCloseTo((from.luminance + to.luminance) / 2);
    });

    it('has stops in rising altitude, the stars fading and the exposure falling as the sun rises', () => {
        PANORAMA_SKY_STOPS.slice(1).forEach((stop, index) => {
            const previous = PANORAMA_SKY_STOPS[index];
            expect(stop.altitude).toBeGreaterThan(previous.altitude);
            expect(stop.stars).toBeLessThanOrEqual(previous.stars);
            expect(stop.luminance).toBeLessThanOrEqual(previous.luminance);
        });
    });
});

describe('the light of the sky', () => {
    it('is the SDK default light by day and a dim sky-lit one at night', () => {
        const day = skyAt(60);
        expect(day.sunIntensity).toBe(1);
        expect(day.ambientIntensity).toBe(1);
        expect(day.sunColor).toBe(pack([255, 255, 255, 255]));
        expect(day.ambientColor).toBe(pack([255, 255, 255, 255]));
        const night = skyAt(-30);
        expect(night.sunIntensity).toBe(0);
        expect(night.ambientIntensity).toBeLessThan(0.3);
    });

    it('brightens as the sun rises', () => {
        PANORAMA_SKY_STOPS.slice(1).forEach((stop, index) => {
            const previous = PANORAMA_SKY_STOPS[index];
            expect(stop.sunLevel).toBeGreaterThanOrEqual(previous.sunLevel);
            expect(stop.ambientLevel).toBeGreaterThan(previous.ambientLevel);
        });
    });
});

describe('panoramaSkyShader', () => {
    it('has no cloud code without clouds', () => {
        const source = panoramaSkyShader(false);
        expect(source).toContain('vec4 skyColor(vec3 rayDir)');
        expect(source).not.toContain('clouds(');
        expect(source).not.toContain('valueNoise');
    });

    it('drifts its clouds with the sun direction, not the wall clock', () => {
        const source = panoramaSkyShader(true);
        expect(source).toContain('clouds(rayDir)');
        expect(source).toContain('u_sunDir.xy');
        expect(source).not.toContain('u_time');
    });
});
