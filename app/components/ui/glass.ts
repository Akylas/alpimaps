// the glass view of the system only follows the width of its view: when the content grows, it is told.
// `view` is the NativeScript view: it is the one that owns the effect view, not its native view
export function fitGlass(view: object) {
    const effectView = __IOS__ ? Reflect.get(view, '_glassEffectView') : null;
    const nativeView = effectView ? Reflect.get(view, 'nativeViewProtected') : null;
    if (nativeView) {
        effectView.frame = nativeView.bounds;
    }
}
