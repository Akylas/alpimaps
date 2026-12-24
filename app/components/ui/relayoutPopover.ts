import { Utils, View } from '@nativescript/core';

/**
 * Lays the content of a popover out again after it changed size inside (a section that opens): on iOS the popover hosts its view in a
 * container that lays it out once, and a layout request goes to the app's root view instead. The popover keeps the size it opened with.
 */
export function relayoutPopover(view: View) {
    if (!__IOS__) {
        return;
    }
    const container = view.nativeViewProtected?.superview;
    if (!container) {
        return;
    }
    const { height, width } = container.frame.size;
    const exactly = Utils.layout.EXACTLY;
    View.measureChild(null, view, Utils.layout.makeMeasureSpec(Utils.layout.toDevicePixels(width), exactly), Utils.layout.makeMeasureSpec(Utils.layout.toDevicePixels(height), exactly));
    container.setNeedsLayout();
    container.layoutIfNeeded();
}
