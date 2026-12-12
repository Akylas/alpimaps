import { Color } from '@nativescript/core';

export type Argb = [number, number, number, number];

/**
 * What the atmosphere does not derive from the sun (SDK atmosphere example): the haze and upper-air tints, the star
 * brightness and the exposure, per sun altitude, and the ground's light: the direct one (warm and fading to nothing as
 * the sun sets) and the ambient one (the sky's: cool and dim at night). Full day is the SDK's default light. The high and space colours are the 3D mode's DAYTIME blues, which
 * at night were the blue-to-black gradient: they are transparent by day, where the scattering alone is the sky.
 * Stops follow the twilights: astronomical (-18), nautical (-12), civil (-6), sunset (0), golden hour (to ~6).
 */
export const PANORAMA_SKY_STOPS: {
    altitude: number;
    fog: Argb;
    high: Argb;
    space: Argb;
    stars: number;
    luminance: number;
    sun: Argb;
    sunLevel: number;
    ambient: Argb;
    ambientLevel: number;
}[] = [
    {
        altitude: -18,
        fog: [255, 0x0e, 0x14, 0x26],
        high: [255, 0x08, 0x0c, 0x1a],
        space: [255, 0x02, 0x03, 0x08],
        stars: 1,
        luminance: 3.4,
        sun: [255, 255, 255, 255],
        sunLevel: 0,
        ambient: [255, 0x7a, 0x8e, 0xc4],
        ambientLevel: 0.28
    },
    {
        altitude: -12,
        fog: [255, 0x24, 0x30, 0x52],
        high: [255, 0x10, 0x1a, 0x34],
        space: [255, 0x05, 0x07, 0x0f],
        stars: 0.9,
        luminance: 3.2,
        sun: [255, 255, 255, 255],
        sunLevel: 0,
        ambient: [255, 0x82, 0x96, 0xcc],
        ambientLevel: 0.32
    },
    {
        altitude: -6,
        fog: [255, 0x5a, 0x4f, 0x72],
        high: [0xa0, 0x2c, 0x3a, 0x6e],
        space: [0xcc, 0x0c, 0x14, 0x30],
        stars: 0.55,
        luminance: 2.5,
        sun: [255, 0xff, 0x8a, 0x50],
        sunLevel: 0,
        ambient: [255, 0x9a, 0xa8, 0xd6],
        ambientLevel: 0.45
    },
    {
        altitude: -2,
        fog: [255, 0xb4, 0x7c, 0x78],
        high: [0x80, 0x9a, 0x58, 0x72],
        space: [0xa0, 0x1a, 0x24, 0x48],
        stars: 0.35,
        luminance: 2,
        sun: [255, 0xff, 0x90, 0x58],
        sunLevel: 0.2,
        ambient: [255, 0xa8, 0xb0, 0xd8],
        ambientLevel: 0.55
    },
    {
        altitude: 0,
        fog: [255, 0xc9, 0x8a, 0x63],
        high: [0x60, 0xe0, 0x6a, 0x3a],
        space: [0x88, 0x14, 0x1c, 0x38],
        stars: 0.3,
        luminance: 1.8,
        sun: [255, 0xff, 0x9a, 0x5a],
        sunLevel: 0.5,
        ambient: [255, 0xb4, 0xb8, 0xdc],
        ambientLevel: 0.65
    },
    {
        altitude: 3,
        fog: [255, 0xe6, 0xb0, 0x88],
        high: [0x38, 0xe0, 0x78, 0x44],
        space: [0x20, 0x14, 0x1c, 0x38],
        stars: 0.05,
        luminance: 1.4,
        sun: [255, 0xff, 0xb8, 0x78],
        sunLevel: 0.8,
        ambient: [255, 0xc8, 0xcc, 0xe4],
        ambientLevel: 0.78
    },
    {
        altitude: 7,
        fog: [255, 0xf4, 0xdc, 0xc4],
        high: [0x18, 0xe0, 0x7c, 0x48],
        space: [0, 0x14, 0x1c, 0x38],
        stars: 0,
        luminance: 1.15,
        sun: [255, 0xff, 0xd9, 0xb0],
        sunLevel: 0.95,
        ambient: [255, 0xe0, 0xe4, 0xf4],
        ambientLevel: 0.9
    },
    {
        altitude: 14,
        fog: [255, 255, 255, 255],
        high: [0, 0xe0, 0x6a, 0x3a],
        space: [0, 0x14, 0x1c, 0x38],
        stars: 0,
        luminance: 1,
        sun: [255, 255, 255, 255],
        sunLevel: 1,
        ambient: [255, 255, 255, 255],
        ambientLevel: 1
    }
];

const hex = ([, red, green, blue]: Argb) => '#' + [red, green, blue].map((channel) => channel.toString(16).padStart(2, '0')).join('');

/**
 * The same light as `skyAt`, as the curve of the SDK's own day cycle (`LightOptions.dayCycleLightStops`). Setting the sun and
 * ambient colours is not enough on a style that states its own (Massif's are white, and the style wins): the day cycle
 * replaces them from the sun's height, and drives `view::brightness`, which the style's palette ramps read.
 * Massif's text and halo colours swap lightness across brightness 0.25 to 0.3 and are the same grey half way: the two stops
 * at 3.4 and 3.6 degrees (a lift of the ambient light) squeeze that flip into a minute of sun altitude instead of about 1.6 degrees.
 */
export const PANORAMA_LIGHT_STOPS = [
    ...PANORAMA_SKY_STOPS.filter((stop) => stop.altitude <= 0),
    { altitude: 3.4, sun: '#ffb878', sunLevel: 0.8, ambient: '#c8cce4', ambientLevel: 0.791 },
    { altitude: 3.6, sun: '#ffb878', sunLevel: 0.8, ambient: '#c8cce4', ambientLevel: 0.953 },
    ...PANORAMA_SKY_STOPS.filter((stop) => stop.altitude > 3)
].map((stop) => ({
    sunAltitude: stop.altitude,
    ambientColor: typeof stop.ambient === 'string' ? stop.ambient : hex(stop.ambient),
    ambientIntensity: stop.ambientLevel,
    sunColor: typeof stop.sun === 'string' ? stop.sun : hex(stop.sun),
    sunIntensity: stop.sunLevel
}));

const smoothStep = (from: number, to: number, value: number) => {
    const amount = Math.max(0, Math.min(1, (value - from) / (to - from)));
    return amount * amount * (3 - 2 * amount);
};
const hexChannels = (color: string) => [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));

/**
 * The light the SDK resolves from `PANORAMA_LIGHT_STOPS` at a sun altitude, as `DayCycleLight::atSunHeight` does: clamped at
 * the ends, a smoothstep between two stops, the direct colour mixed in linear light. What the SDK then lights its fog with, so
 * a colour meant to land on screen as it is can be divided by it (`unlitFog`): `skyAt`'s straight line between its own stops
 * is not it.
 */
export function lightAt(sunAltitude: number) {
    const stops = PANORAMA_LIGHT_STOPS;
    const last = stops.length - 1;
    let upper = 1;
    while (upper < last && stops[upper].sunAltitude < sunAltitude) {
        upper++;
    }
    const from = stops[Math.min(upper - 1, last)];
    const to = stops[upper];
    const amount = sunAltitude <= stops[0].sunAltitude ? 0 : sunAltitude >= stops[last].sunAltitude ? 1 : smoothStep(from.sunAltitude, to.sunAltitude, sunAltitude);
    const [start, end] = sunAltitude <= stops[0].sunAltitude ? [stops[0], stops[0]] : sunAltitude >= stops[last].sunAltitude ? [stops[last], stops[last]] : [from, to];
    const sunColor = hexChannels(start.sunColor).map((channel, index) =>
        Math.round(Math.pow(Math.pow(channel / 255, 2.2) * (1 - amount) + Math.pow(hexChannels(end.sunColor)[index] / 255, 2.2) * amount, 1 / 2.2) * 255)
    );
    return {
        ambientIntensity: start.ambientIntensity * (1 - amount) + end.ambientIntensity * amount,
        sunIntensity: start.sunIntensity * (1 - amount) + end.sunIntensity * amount,
        sunColor
    };
}

function mixArgb(from: Argb, to: Argb, amount: number) {
    const [alpha, red, green, blue] = from.map((channel, index) => Math.round(channel + (to[index] - channel) * amount));
    return new Color(alpha, red, green, blue).argb;
}

/** The two stops an altitude sits between, and how far along: before the first and past the last it is that stop. */
function stopsAt(sunAltitude: number) {
    const stops = PANORAMA_SKY_STOPS;
    const upper = stops.findIndex((stop) => sunAltitude < stop.altitude);
    const from = stops[upper < 0 ? stops.length - 1 : Math.max(0, upper - 1)];
    const to = stops[upper < 0 ? stops.length - 1 : upper];
    const span = to.altitude - from.altitude;
    const amount = span > 0 ? Math.min(1, Math.max(0, (sunAltitude - from.altitude) / span)) : 0;
    return { from, to, amount };
}

export function skyAt(sunAltitude: number) {
    const { amount, from, to } = stopsAt(sunAltitude);
    return {
        fog: mixArgb(from.fog, to.fog, amount),
        high: mixArgb(from.high, to.high, amount),
        space: mixArgb(from.space, to.space, amount),
        stars: from.stars + (to.stars - from.stars) * amount,
        luminance: from.luminance + (to.luminance - from.luminance) * amount,
        sunColor: mixArgb(from.sun, to.sun, amount),
        sunIntensity: from.sunLevel + (to.sunLevel - from.sunLevel) * amount,
        ambientColor: mixArgb(from.ambient, to.ambient, amount),
        ambientIntensity: from.ambientLevel + (to.ambientLevel - from.ambientLevel) * amount
    };
}

/** The style's own hillshade colours (`auto` of the outdoor look): full daylight leaves them as they are. */
export const HILLSHADE_BASE = { highlight: '#faf8f5', accent: '#847362', shadow: '#544c45' };

/** The darkest the hillshade goes, as a share of its daylight colours: a night ground still has its relief. */
const HILLSHADE_NIGHT_FLOOR = 0.3;

/**
 * The hillshade's colours for a sun altitude. They are the style's own parameters, which no light grades (the shaded relief
 * has no emissive): left alone they stay snow white at night and grey at dawn. The sun's colour in the share it lights, the
 * sky's ambient in the rest, dimmed as the light is.
 */
export function hillshadeTint(sunAltitude: number) {
    const { amount, from, to } = stopsAt(sunAltitude);
    const sunLevel = from.sunLevel + (to.sunLevel - from.sunLevel) * amount;
    const ambientLevel = from.ambientLevel + (to.ambientLevel - from.ambientLevel) * amount;
    const exposure = HILLSHADE_NIGHT_FLOOR + (1 - HILLSHADE_NIGHT_FLOOR) * Math.min(1, 0.35 * ambientLevel + 0.65 * sunLevel);
    const tint = [1, 2, 3].map((channel) => {
        const sun = from.sun[channel] + (to.sun[channel] - from.sun[channel]) * amount;
        const ambient = from.ambient[channel] + (to.ambient[channel] - from.ambient[channel]) * amount;
        return ((sun * sunLevel + ambient * (1 - sunLevel)) / 255) * exposure;
    });
    const tinted = (base: string) =>
        '#' +
        [1, 3, 5]
            .map((start, channel) =>
                Math.round(Math.min(255, parseInt(base.slice(start, start + 2), 16) * tint[channel]))
                    .toString(16)
                    .padStart(2, '0')
            )
            .join('');
    return { highlight: tinted(HILLSHADE_BASE.highlight), accent: tinted(HILLSHADE_BASE.accent), shadow: tinted(HILLSHADE_BASE.shadow) };
}

const CLOUD_FUNCTIONS = [
    'float hash21(vec2 point) {',
    '  return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);',
    '}',
    'float valueNoise(vec2 point) {',
    '  vec2 cell = floor(point), blend = fract(point);',
    '  blend = blend * blend * (3.0 - 2.0 * blend);',
    '  return mix(mix(hash21(cell), hash21(cell + vec2(1.0, 0.0)), blend.x),',
    '             mix(hash21(cell + vec2(0.0, 1.0)), hash21(cell + vec2(1.0, 1.0)), blend.x), blend.y);',
    '}',
    // A flat deck the ray is projected onto; the octaves are rotated against each other or the grid shows.
    // The deck drifts with the sun's direction, the only thing here that follows the chosen moment (u_time is the wall
    // clock): it is continuous, unlike the azimuth, and each octave's rotation and scale move it at its own pace.
    'float clouds(vec3 dir) {',
    '  if (dir.z <= 0.02) return 0.0;',
    '  vec2 point = dir.xy / dir.z * 1.7 + u_sunDir.xy * 1.5;',
    '  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);',
    '  float density = 0.50 * valueNoise(point);',
    '  point = rot * point * 2.1; density += 0.25 * valueNoise(point);',
    '  point = rot * point * 2.3; density += 0.15 * valueNoise(point);',
    '  point = rot * point * 2.7; density += 0.10 * valueNoise(point);',
    '  return smoothstep(0.46, 0.74, density) * smoothstep(0.02, 0.25, dir.z);',
    '}'
];

// The sky goes dark from high up whatever the sun does (the SDK reads the camera's real height), and a dark sky with no
// stars in it is a hole: these are the SDK's own stars (same cells), fading in with the height and out with its own.
const SPACE_STAR_FUNCTIONS = [
    'float spaceStars(vec3 rayDir) {',
    '  vec2 sc = vec2(atan(rayDir.y, rayDir.x), asin(clamp(rayDir.z, -1.0, 1.0))) * 320.0;',
    '  vec2 cell = floor(sc);',
    '  float pick = hash21(cell);',
    '  float d = length(fract(sc) - vec2(hash21(cell + 1.7), hash21(cell + 5.3)));',
    '  float star = step(0.982, pick) * smoothstep(0.34, 0.02, d) * (0.4 + 0.6 * fract(pick * 37.0));',
    '  return star * smoothstep(0.0, 0.10, rayDir.z) * smoothstep(30000.0, 120000.0, u_cameraHeight) * (1.0 - clamp(u_starIntensity, 0.0, 1.0)) * 1.7;',
    '}'
];

const CLOUD_LAYER = [
    // no cloud at night: grey blotches over a dark sky read as a bright one
    '  float cover = clouds(rayDir) * smoothstep(-0.10, 0.02, u_sunDir.z);',
    // lit by the sun from sunset on, orange at the horizon and white high up; blue-grey in the sky's own light before
    '  float lit = smoothstep(-0.12, 0.10, u_sunDir.z);',
    '  vec3 sunLight = u_sunColor.rgb * 1.1 * mix(vec3(1.0, 0.62, 0.42), vec3(1.0), smoothstep(0.02, 0.40, u_sunDir.z));',
    '  vec3 cloudColor = mix(vec3(0.40, 0.42, 0.56), sunLight, lit);',
    '  col = mix(col, cloudColor, cover * (0.30 + 0.55 * lit));'
];

/**
 * The panorama's sky: the SDK's own scattering plus, with `withClouds`, a sun-lit cloud deck by day. Stars are NOT
 * drawn here: the wrapper adds them after `skyColor` from `FogOptions.starIntensity`, which the panorama sets to 0
 * when its own star layer is on (and then there are no clouds either: they hide the stars). Contract and helper
 * names: SDK docs/features/sky-sun-shadows.md. A new source rebuilds the sky program: apply it once per flag.
 */
export function panoramaSkyShader(withClouds: boolean) {
    return [
        ...(withClouds ? [...CLOUD_FUNCTIONS, ...SPACE_STAR_FUNCTIONS] : []),
        'vec4 skyColor(vec3 rayDir) {',
        // below the horizon only a gap shows (the terrain ends at the view distance, or a tile is not there yet):
        // carry the horizon's colour down into it instead of the flat ground colour, which showed as a band
        '  if (rayDir.z < 0.001) rayDir = normalize(vec3(rayDir.xy, 0.001));',
        '  float elevation = asin(clamp(rayDir.z, -1.0, 1.0));',
        '  vec3 scattered = atmosphere(rayDir, u_sunDir) * (8.0 / u_atmosphere.y);',
        '  vec3 col = tonemap(scattered) / tonemap(vec3(11.2));',
        '  col = atmosphereTint(col, elevation);',
        ...(withClouds ? [...CLOUD_LAYER, '  col += vec3(spaceStars(rayDir));'] : []),
        '  return sunDisc(vec4(col, 1.0), rayDir);',
        '}'
    ].join('\n');
}

/** The fog top altitude the default blend was tuned for. */
const HAZE_REFERENCE_ALTITUDE = 2500;

/**
 * The fog's vertical range is read off the ground's height, which the sky, at infinity, has none of: how high the haze
 * climbs there is the horizon blend. It follows the fog top altitude, so the one slider moves the haze on both.
 */
export function skyHazeBlend(topAltitude: number, defaultBlend: number) {
    return Math.min(0.35, Math.max(0.002, (defaultBlend * (topAltitude || 0)) / HAZE_REFERENCE_ALTITUDE));
}
