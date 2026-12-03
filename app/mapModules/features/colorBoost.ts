import type { MassifMap, MassifObject } from '@nativescript-community/ui-massifmaps/api';
import { get } from 'svelte/store';
import { registerMapModule } from '~/mapModules/registry';
import { colorBoostContrast, colorBoostSaturation } from '~/stores/mapStore';

const EFFECT_ID = 'effect.colorBoost';

// Works on the premultiplied frame, so the color is un-premultiplied first. Saturation mixes away from
// the luma, contrast pivots on mid grey.
const COLOR_BOOST_SHADER = `#version 100
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D uColorTex;
uniform vec2 uInvScreenSize;
uniform float uSaturation;
uniform float uContrast;

void main(void) {
    vec4 color = texture2D(uColorTex, gl_FragCoord.xy * uInvScreenSize);
    vec3 rgb = color.a > 0.0 ? color.rgb / color.a : color.rgb;
    float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = mix(vec3(luma), rgb, uSaturation);
    rgb = (rgb - 0.5) * uContrast + 0.5;
    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0) * color.a, color.a);
}`;

let map: MassifMap = null;
let effect: MassifObject = null;

function dropEffect() {
    if (!effect) {
        return;
    }
    map?.camera().renderer().set('postProcessEffect', null);
    effect.destroy();
    effect = null;
}

/** Neutral sliders take the effect off the map: its offscreen pass is not free, and most screens do not need it. */
function applyColorBoost() {
    if (!map) {
        return;
    }
    const saturation = get(colorBoostSaturation);
    const contrast = get(colorBoostContrast);
    if (saturation === 1 && contrast === 1) {
        dropEffect();
        return;
    }
    if (!effect) {
        effect = map.object('effect', EFFECT_ID, {
            type: 'postprocess',
            name: EFFECT_ID,
            fragmentShader: COLOR_BOOST_SHADER
        });
    }
    effect.apply({
        'floatParams.uSaturation': saturation,
        'floatParams.uContrast': contrast
    });
    // set again for the uniforms to reach a frame already drawn
    map.camera().renderer().set('postProcessEffect', effect.handle);
}

function onMapReady(massifMap: MassifMap) {
    map = massifMap;
    effect = null;
    applyColorBoost();
}

function onMapDestroyed() {
    effect = null;
    map = null;
}

// a subscription fires once at start, before any map: applyColorBoost then has nothing to do
colorBoostSaturation.subscribe(applyColorBoost);
colorBoostContrast.subscribe(applyColorBoost);

registerMapModule('colorBoost', { onMapReady, onMapDestroyed });

declare module '~/mapModules/registry' {
    interface MapModules {
        colorBoost: { onMapReady: (map: MassifMap) => void; onMapDestroyed: () => void };
    }
}
