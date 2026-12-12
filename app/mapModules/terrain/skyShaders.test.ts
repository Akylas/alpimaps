import { describe, expect, it, vi } from 'vitest';
import { HILLSHADE_BASE, PANORAMA_LIGHT_STOPS, PANORAMA_SKY_STOPS, hillshadeTint, lightAt, panoramaSkyShader, skyAt, skyHazeBlend } from './skyShaders';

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

    it('shows stars from the height of the camera, only where the shader draws the stars', () => {
        const source = panoramaSkyShader(true);
        expect(source).toContain('u_cameraHeight');
        expect(source).toContain('spaceStars(rayDir)');
        expect(panoramaSkyShader(false)).not.toContain('spaceStars');
    });

    it('drifts its clouds with the sun direction, not the wall clock', () => {
        const source = panoramaSkyShader(true);
        expect(source).toContain('clouds(rayDir)');
        expect(source).toContain('u_sunDir.xy');
        expect(source).not.toContain('u_time');
    });
});

describe('lightAt', () => {
    it('is each stop of the day cycle exactly at its altitude', () => {
        for (const stop of PANORAMA_LIGHT_STOPS) {
            const light = lightAt(stop.sunAltitude);
            expect(light.ambientIntensity).toBeCloseTo(stop.ambientIntensity, 5);
            expect(light.sunIntensity).toBeCloseTo(stop.sunIntensity, 5);
        }
    });

    it('holds the first stop before it and the last past it', () => {
        expect(lightAt(-90).ambientIntensity).toBeCloseTo(PANORAMA_LIGHT_STOPS[0].ambientIntensity, 5);
        expect(lightAt(90).sunIntensity).toBeCloseTo(1, 5);
    });

    it('eases between two stops like the SDK (a smoothstep), not along a straight line', () => {
        const first = PANORAMA_LIGHT_STOPS[0];
        const second = PANORAMA_LIGHT_STOPS[1];
        const quarter = first.sunAltitude + (second.sunAltitude - first.sunAltitude) / 4;
        const straight = first.ambientIntensity + (second.ambientIntensity - first.ambientIntensity) / 4;
        expect(lightAt(quarter).ambientIntensity).toBeLessThan(straight);
    });
});

describe('hillshadeTint', () => {
    const channels = (color: string) => [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
    const luminance = (color: string) => channels(color).reduce((sum, channel) => sum + channel, 0);

    it("is the style's own colours in full daylight", () => {
        expect(hillshadeTint(60)).toEqual(HILLSHADE_BASE);
    });

    it('is dark and cool at night: the highlight no longer reads as snow', () => {
        const night = hillshadeTint(-18);
        expect(luminance(night.highlight)).toBeLessThan(luminance(HILLSHADE_BASE.highlight) * 0.5);
        const [red, , blue] = channels(night.highlight);
        expect(blue).toBeGreaterThan(red);
    });

    it('is warm and dimmer than the day at the horizon: orange, not grey', () => {
        const dawn = hillshadeTint(0);
        const [red, , blue] = channels(dawn.highlight);
        expect(red).toBeGreaterThan(blue + 20);
        expect(luminance(dawn.highlight)).toBeLessThan(luminance(HILLSHADE_BASE.highlight));
        expect(luminance(dawn.highlight)).toBeGreaterThan(luminance(hillshadeTint(-18).highlight));
    });

    it('darkens the shadow and the accent with it', () => {
        for (const key of ['accent', 'shadow'] as const) {
            expect(luminance(hillshadeTint(-18)[key])).toBeLessThan(luminance(HILLSHADE_BASE[key]));
        }
    });
});

describe('skyHazeBlend', () => {
    it('keeps the default blend at the default top altitude and follows the altitude', () => {
        expect(skyHazeBlend(2500, 0.1)).toBeCloseTo(0.1, 5);
        expect(skyHazeBlend(1250, 0.1)).toBeCloseTo(0.05, 5);
        expect(skyHazeBlend(5000, 0.1)).toBeCloseTo(0.2, 5);
    });

    it('keeps following the altitude down to a thin haze, and stays within what the sky can show', () => {
        expect(skyHazeBlend(200, 0.1)).toBeLessThan(skyHazeBlend(300, 0.1));
        expect(skyHazeBlend(100, 0.1)).toBeLessThan(skyHazeBlend(200, 0.1));
        expect(skyHazeBlend(6000, 0.1)).toBeLessThanOrEqual(0.35);
    });

    it('is the thinnest haze with no top altitude, not a jump back to the default', () => {
        expect(skyHazeBlend(0, 0.1)).toBeGreaterThan(0);
        expect(skyHazeBlend(0, 0.1)).toBeLessThan(skyHazeBlend(100, 0.1));
    });
});
