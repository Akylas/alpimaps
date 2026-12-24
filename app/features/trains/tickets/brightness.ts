import { Application } from '@nativescript/core';

/**
 * Raises the screen to full brightness for this window until the returned function is called (a code is read better lit; the system's own level
 * comes back with the window's default). Only this window: the system setting is not touched. Android only, a no-op elsewhere.
 */
export function raiseBrightness(): () => void {
    if (!__ANDROID__) {
        return () => undefined;
    }
    const window = Application.android?.foregroundActivity?.getWindow();
    if (!window) {
        return () => undefined;
    }
    const attributes = window.getAttributes();
    // `-1`: follow the system (BRIGHTNESS_OVERRIDE_NONE)
    const previous = attributes.screenBrightness;
    attributes.screenBrightness = 1;
    window.setAttributes(attributes);
    return () => {
        const restored = window.getAttributes();
        restored.screenBrightness = previous;
        window.setAttributes(restored);
    };
}
