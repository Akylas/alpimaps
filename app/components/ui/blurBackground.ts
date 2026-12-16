import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
import type { GridLayout } from '@nativescript/core';

/** iOS: a plain system blur behind a layout, so what scrolls under it does not show through. Nothing elsewhere. */
export function blurBackground(node: NativeViewElementNode<GridLayout>) {
    if (!__IOS__) {
        return undefined;
    }
    const addBlur = () => {
        const view = node.nativeView.ios as UIView;
        const blur = UIVisualEffectView.alloc().initWithEffect(UIBlurEffect.effectWithStyle(UIBlurEffectStyle.SystemUltraThinMaterial));
        blur.autoresizingMask = UIViewAutoresizing.FlexibleWidth | UIViewAutoresizing.FlexibleHeight;
        blur.frame = view.bounds;
        view.insertSubviewAtIndex(blur, 0);
    };
    node.nativeView.on('loaded', addBlur);
    return {
        destroy() {
            node.nativeView?.off('loaded', addBlur);
        }
    };
}
