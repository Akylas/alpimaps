import { restartApp } from '@akylas/nativescript-app-utils';
import { lc } from '@nativescript-community/l';
import { MDCAlertControlerOptions, alert, confirm } from '@nativescript-community/ui-dialogs';
import { HorizontalPosition, PopoverOptions, VerticalPosition } from '@nativescript-community/ui-popover';
import { closePopover, showPopover } from '@nativescript-community/ui-popover/svelte';
import { AlertOptions, Application, ApplicationSettings, GridLayout, Utils, View } from '@nativescript/core';
import { SDK_VERSION, copyToClipboard, debounce } from '@nativescript/core/utils';
import { tryCatchFunction } from '@shared/utils/ui';
import { showError } from '@shared/utils/showError';
import { navigate } from '@shared/utils/svelte/ui';
import { hideLoading, openLink, showSlidersPopover as showSharedSlidersPopover, showSnack, showToast } from '@shared/utils/ui';
import { ComponentProps } from 'svelte';
import { ComponentInstanceInfo, resolveComponentElement } from '@nativescript-community/svelte-native/dom';
import { get } from 'svelte/store';
import type OptionSelect__SvelteComponent_ from '~/components/common/OptionSelect.svelte';
import { MENU_BACK, type MenuAction, type MenuPage, menuWidth } from '~/components/ui/menuLayout';
import { Group } from '~/models/Item';
import { colors, fontScale, screenHeightDips, screenWidthDips } from '~/variables';

export * from '@shared/utils/ui';

export async function openURL(url) {
    const useInAppBrowser = ApplicationSettings.getBoolean('url_use_inapp_browser', true);
    if (useInAppBrowser) {
        return openLink(url);
    } else {
        Utils.openUrl(url);
    }
}

export async function promptForGroup(defaultGroup: string, groups?: Group[]): Promise<string> {
    const TagView = (await import('~/components/common/TagView.svelte')).default;
    const componentInstanceInfo = resolveComponentElement(TagView, { groups, defaultGroup });
    const modalView: View = componentInstanceInfo.element.nativeView;
    const result = await confirm({ view: modalView, okButtonText: lc('set'), cancelButtonText: lc('cancel') });
    const currentGroupText = componentInstanceInfo.viewInstance['currentGroupText'];
    try {
        modalView._tearDownUI();
        componentInstanceInfo.viewInstance.$destroy(); // don't let an exception in destroy kill the promise callback
    } catch (error) {}
    if (result) {
        return currentGroupText;
    }
    return null;
}

export async function showAlertOptionSelect<T>(props?: ComponentProps<OptionSelect__SvelteComponent_>, options?: Partial<AlertOptions & MDCAlertControlerOptions>) {
    const component = (await import('~/components/common/OptionSelect.svelte')).default;
    let componentInstanceInfo: ComponentInstanceInfo<GridLayout, OptionSelect__SvelteComponent_>;
    // the title moves from the native dialog into the view, as the sky panel header
    const { title, ...alertOptions } = options ?? {};
    const headerHeight = title && typeof props?.height === 'number' ? PANEL_HEADER_HEIGHT : 0;
    try {
        componentInstanceInfo = resolveComponentElement(component, {
            onClose: (result) => {
                view.bindingContext.closeCallback(result);
            },
            onCheckBox(item, value, e) {
                view.bindingContext.closeCallback(item);
            },
            trackingScrollView: 'collectionView',
            title,
            ...props,
            ...(headerHeight ? { height: (props.height as number) + headerHeight } : {})
        }) as ComponentInstanceInfo<GridLayout, OptionSelect__SvelteComponent_>;
        const view: View = componentInstanceInfo.element.nativeView;
        const result = await alert({
            view,
            okButtonText: lc('cancel'),
            ...alertOptions
        });
        return result;
    } catch (err) {
        throw err;
    } finally {
        componentInstanceInfo.element.nativeElement._tearDownUI();
        componentInstanceInfo.viewInstance.$destroy();
        componentInstanceInfo = null;
    }
}

const PANEL_HEADER_HEIGHT = 64;

// the shared slider popovers, in the PanelPopover look
export function panelPopoverStyle(currentColors = get(colors)) {
    const { colorHairline, colorPanel } = currentColors;
    // null on iOS: keep the native popover background
    return { backgroundColor: __IOS__ ? null : colorPanel, props: { backgroundColor: colorPanel, borderColor: colorHairline, borderRadius: 20, borderWidth: 1 } };
}
/** The popover with one slider of the design (`ui/SliderMenu.svelte`), for a long press on a control that has a value. */
export async function showSliderPopover({
    anchor,
    debounceDuration = 100,
    defaultValue,
    formatter,
    horizPos = HorizontalPosition.ALIGN_LEFT,
    icon,
    max = 100,
    min = 0,
    onChange,
    step,
    title,
    value,
    valueFormatter,
    vertPos = VerticalPosition.CENTER
}: {
    anchor: View;
    debounceDuration?: number;
    defaultValue?: number;
    formatter?: (value: number) => string;
    horizPos?: HorizontalPosition;
    icon?: string;
    max?: number;
    min?: number;
    onChange?: (value: number) => void;
    step?: number;
    title?: string;
    value?: number;
    valueFormatter?: (value: number) => string;
    vertPos?: VerticalPosition;
}) {
    const SliderMenu = (await import('~/components/ui/SliderMenu.svelte')).default;
    return showPopover({
        view: SliderMenu,
        anchor,
        horizPos,
        vertPos,
        props: { title, icon, min, max, step, value, defaultValue, formatter, valueFormatter, onChange: debounceDuration ? debounce(onChange, debounceDuration) : onChange }
    });
}
export function showSlidersPopover(options: Parameters<typeof showSharedSlidersPopover>[0]) {
    return showSharedSlidersPopover({ ...panelPopoverStyle(), ...options });
}

export async function showPopoverMenu<T = any>({
    anchor,
    closeOnClose = true,
    horizPos,
    onClose,
    onLongPress,
    options,
    props,
    vertPos
}: { options; anchor; onClose?; onLongPress?; props?; closeOnClose? } & Partial<PopoverOptions>) {
    const { colorPanel } = get(colors);
    const OptionSelect = (await import('~/components/common/OptionSelect.svelte')).default;
    const scale = Math.sqrt(get(fontScale));
    const rowHeight = props?.rowHeight ?? 60 * scale;
    const separatorHeight = props?.separatorHeight ?? 12 * scale;
    const separatorCount = options.filter((option) => option.type === 'separator').length;
    const tilesOptions = options.filter((option) => option.type === 'tiles');
    const footerCount = options.filter((option) => option.type === 'footer').length;
    const tileRowHeight = props?.tileRowHeight ?? 92 * scale;
    const footerHeight = props?.footerHeight ?? 56 * scale;
    const tilesHeights = tilesOptions.map((option) => Math.ceil(option.tiles.length / (option.columns ?? 3)) * tileRowHeight);
    const tilesHeight = tilesHeights.length ? Math.max(...tilesHeights) : 0;
    const toggleColumns = Math.min(props?.toggles?.length ?? 0, 2);
    const togglesHeight = toggleColumns ? 14 + Math.ceil(props.toggles.length / toggleColumns) * 42 : 0;
    const specialCount = separatorCount + tilesOptions.length + footerCount;
    const result: T = await showPopover({
        // null on iOS: keep the native popover background, which draws the radius and shadow too
        backgroundColor: __IOS__ ? null : colorPanel,
        view: OptionSelect,
        anchor,
        horizPos: horizPos ?? HorizontalPosition.ALIGN_LEFT,
        vertPos: vertPos ?? VerticalPosition.CENTER,
        props: {
            borderRadius: __IOS__ ? 0 : 20,
            panel: !__IOS__,
            elevation: __ANDROID__ ? 3 : 0,
            margin: __IOS__ ? 0 : 4,
            fontWeight: 500,
            containerColumns: 'auto',
            separatorHeight,
            tilesHeight,
            footerHeight,
            // the toggle pills above the list, when there are some
            height: Math.min(
                rowHeight * (options.length - specialCount) +
                    separatorHeight * separatorCount +
                    tilesHeights.reduce((sum, value) => sum + value, 0) +
                    footerHeight * footerCount +
                    togglesHeight +
                    12 * scale,
                props?.maxHeight ?? 300
            ),
            width: Math.min(200 * scale, screenWidthDips * 0.9),
            options,
            onLongPress,
            onClose: tryCatchFunction(
                async (item) => {
                    if (closeOnClose) {
                        if (__IOS__) {
                            // on iOS we need to wait or if onClose shows an alert dialog it wont work
                            await closePopover();
                        } else {
                            closePopover();
                        }
                    }
                    return onClose?.(item);
                },
                undefined,
                hideLoading
            ),
            ...(props || {}),
            rowHeight: !!props?.autoSizeListItem ? null : rowHeight
        },
        onDismiss: () => {
            if (__ANDROID__) {
                setTimeout(() => {
                    const currentFocus = Application.android.startActivity?.getCurrentFocus();
                    currentFocus?.clearFocus();
                }, 0);
            }
        }
    });
    return result;
}

/**
 * The popover menu of the design (`ui/ActionMenu.svelte`): the menu of an item or a choice menu. Resolves with the action picked,
 * once the popover is gone, or with nothing when it is dismissed. An action with a `page` is a sub menu: it opens at the same
 * anchor, with a back arrow to the page it came from. `onShown` hands over `update`, to change the page (its subtitle, say) when
 * what it tells arrives after the menu is open.
 */
export async function showActionMenu<T extends MenuAction>(
    page: MenuPage<T>,
    { anchor, horizPos, onShown, point, vertPos }: { anchor: View; onShown?: (update: (patch: Partial<MenuPage<T>>) => void) => void } & Pick<Partial<PopoverOptions>, 'horizPos' | 'point' | 'vertPos'>
): Promise<T | undefined> {
    const ActionMenu = (await import('~/components/ui/ActionMenu.svelte')).default;
    const trail: MenuPage<T>[] = [];
    let current = page;
    // a sub menu replaces the popover: the same anchor, a back arrow to the page before
    for (;;) {
        const shown = current;
        const picked: T | undefined = await showPopover(
            {
                view: ActionMenu,
                anchor,
                point,
                horizPos: horizPos ?? HorizontalPosition.ALIGN_RIGHT,
                vertPos: vertPos ?? VerticalPosition.BELOW,
                props: { page: shown, width: menuWidth(page), back: trail.length > 0, onPick: (action) => closePopover(action), maxHeight: screenHeightDips * 0.7 },
                onDismiss: () => {
                    if (__ANDROID__) {
                        setTimeout(() => Application.android.startActivity?.getCurrentFocus()?.clearFocus(), 0);
                    }
                }
            },
            // only for the page it was asked for
            trail.length || !onShown ? undefined : ({ viewInstance }) => onShown((patch) => viewInstance.$set({ page: { ...shown, ...patch } }))
        );
        if (picked === MENU_BACK) {
            current = trail.pop();
        } else if (picked?.page) {
            trail.push(current);
            current = picked.page;
        } else {
            return picked;
        }
    }
}

export function createView<T extends View>(claz: new () => T, props: Partial<Pick<T, keyof T>> = {}, events?) {
    const view: T = new claz();
    Object.assign(view, props);
    if (events) {
        Object.keys(events).forEach((k) => view.on(k, events[k]));
    }
    return view;
}
export async function showSettings(props?) {
    const Settings = (await import('~/components/settings/Settings.svelte')).default;
    navigate({
        page: Settings,
        props
    });
}

let confirmingRestart = false;
export async function confirmRestartApp() {
    if (confirmingRestart) {
        return;
    }
    try {
        confirmingRestart = true;
        if (__ANDROID__) {
            DEV_LOG && console.log('confirm restart');
            const result = await confirm({
                message: lc('restart_app'),
                okButtonText: lc('restart'),
                cancelButtonText: lc('later')
            });
            if (result) {
                restartApp();
            }
        } else {
            await showSnack({ message: lc('please_restart_app') });
        }
    } finally {
        confirmingRestart = false;
    }
}

export function copyTextToClipboard(text) {
    copyToClipboard(text);
    showToast(lc('copied_to_clipboard', text));
}
