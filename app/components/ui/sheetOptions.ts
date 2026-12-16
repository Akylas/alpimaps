import { showBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
import { Application, Color } from '@nativescript/core';
import { isGlass } from '~/helpers/theme';
import { get } from 'svelte/store';
import { colors } from '~/variables';

type ShowOptions = Parameters<typeof showBottomSheet>[0];

/**
 * Shows a settings sheet (`SettingsSheet`). iOS 26: the system sheet is glass when the app paints nothing behind it
 * (`transparent`), the content then paints only the section cards. Android: the dialog does not cover the navigation bar,
 * so while the sheet is open the bar takes the tone of the sheet and the sheet reaches the screen edge. iOS: the content
 * reaches under the home indicator (`ignoreBottomSafeArea`), the lists keep their own bottom inset. Android: the content starts at
 * the top of the sheet under the handle (`grabberOverlaysContent`) and is clipped to the rounded corners (`clipToShape`), so the
 * lists scroll up to the edge of the sheet; the sheet takes the room of the handle itself.
 */
export async function showSettingsSheet(options: ShowOptions) {
    const window = __ANDROID__ ? Application.android.startActivity?.getWindow() : null;
    const previous = window?.getNavigationBarColor();
    window?.setNavigationBarColor(new Color(get(colors).colorSurfaceContainerLow).android);
    try {
        return await showBottomSheet({ skipCollapsedState: true, transparent: isGlass, ignoreBottomSafeArea: true, grabberOverlaysContent: true, clipToShape: true, ...options });
    } finally {
        if (window && previous !== undefined) {
            window.setNavigationBarColor(previous);
        }
    }
}
