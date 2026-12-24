// first: sets the Mac Catalyst app delegate before plugins create their own
import { startWindowHelper } from '@shared/utils/window';
// the SQLite engine (libsqlite.so shared with massif on Android with WAL, the process SQLite on iOS) for @nativescript-community/sqlite-core
import '@nativescript-community/sqlite-shared-engine';
// (com as any).tns.Runtime.getCurrentRuntime().enableVerboseLogging();
import { GestureRootView, install as installGestures } from '@nativescript-community/gesturehandler';
import { setGeoLocationKeys } from '@nativescript-community/gps';
import { installMixins as installUIMixins } from '@nativescript-community/systemui';
import { overrideSpanAndFormattedString } from '@nativescript-community/text';
import SwipeMenuElement from '@nativescript-community/ui-collectionview-swipemenu/svelte';
import CollectionViewElement from '@nativescript-community/ui-collectionview/svelte';
import { initialize } from '@nativescript-community/ui-image';
import { install as installBottomSheets } from '@nativescript-community/ui-bottomsheet';
import { installMixins, themer } from '@nativescript-community/ui-core';
import PagerElement from '@nativescript-community/ui-pager/svelte';
import { Application, ApplicationSettings, Trace } from '@nativescript/core';
import { Frame, NavigatedData, Page } from '@nativescript/core/ui';
import { init as sharedInit } from '@shared/index';
import { svelteNative } from '@nativescript-community/svelte-native';
import { FrameElement, PageElement, registerElement, registerNativeViewElement } from '@nativescript-community/svelte-native/dom';
import Map from '~/components/map/Map.svelte';
import { getBGServiceInstance } from '~/services/BgService';
import { start as startThemeHelper } from '~/helpers/theme';
import { networkService } from '~/services/NetworkService';
import { showError } from '@shared/utils/showError';
import { startSentry } from '@shared/utils/sentry';
import { installSvelteFlushGuard } from '@shared/utils/svelteFlushGuard';
import { NestedScrollView } from '@shared/components/NestedScrollView';
import { SETTINGS_ENABLE_CRASH_REPORT } from '~/utils/constants';
import { installBottomSheetMinHeight } from '~/utils/ui/bottomSheetSize';
import { installPopoverDismiss } from '~/utils/ui/popoverDismiss';
import { installTapThrottle } from '~/utils/ui/tapThrottle';

// an error thrown by a Svelte update is reported, and the scheduler un-frozen: see the guard
installSvelteFlushGuard((error) => {
    DEV_LOG && console.error('SVELTE FLUSH ERROR', error, error?.['stack']);
    showError(error instanceof Error ? error : String(error), { silent: true });
});

try {
    const shouldEnableSentry = ApplicationSettings.getBoolean(SETTINGS_ENABLE_CRASH_REPORT, PLAY_STORE_BUILD);
    if (shouldEnableSentry) {
        startSentry();
    }
    installGestures(true);
    installMixins();
    installBottomSheets();
    installBottomSheetMinHeight();
    installTapThrottle();
    installPopoverDismiss();
    installUIMixins();
    overrideSpanAndFormattedString();
    initialize();

    setGeoLocationKeys('lat', 'lon');

    registerNativeViewElement('absolutelayout', () => require('@nativescript/core').AbsoluteLayout);
    registerElement('frame', () => new FrameElement());
    registerElement('page', () => new PageElement());
    // <appPage>, <appBar>, <appBarItem>, <appPageOverlay>
    require('@nativescript-community/ui-appbar/svelte').register();
    registerNativeViewElement('segmentedbar', () => require('@nativescript-community/ui-segmentedbar').SegmentedBar, null, {}, { override: true });
    registerNativeViewElement('bottomnavigationbar', () => require('@nativescript-community/ui-bottomnavigationbar').BottomNavigationBar);
    registerNativeViewElement('bottomnavigationtab', () => require('@nativescript-community/ui-bottomnavigationbar').BottomNavigationTab);
    registerNativeViewElement('floatingactionbutton', () => require('@nativescript-community/ui-floatingactionbutton').FloatingActionButton);
    registerNativeViewElement('gridlayout', () => require('@nativescript/core').GridLayout);
    registerNativeViewElement('scrollview', () => NestedScrollView);
    registerNativeViewElement('stacklayout', () => require('@nativescript/core').StackLayout);
    registerNativeViewElement('wraplayout', () => require('@nativescript/core').WrapLayout);
    registerNativeViewElement('image', () => require('@nativescript-community/ui-image').Img);
    registerNativeViewElement('flexlayout', () => require('@nativescript/core').FlexboxLayout);
    // registerNativeViewElement('ctextfield', () => require('@nativescript/core').TextField);
    // registerNativeViewElement('image', () => require('@nativescript/core').Image);
    registerNativeViewElement('span', () => require('@nativescript/core').Span);
    registerNativeViewElement('button', () => require('@nativescript/core').Button);

    registerNativeViewElement('mdbutton', () => require('@nativescript-community/ui-button').Button, null, {}, { override: true });
    registerNativeViewElement('label', () => require('@nativescript-community/ui-label').Label, null, {}, { override: true });
    registerNativeViewElement('activityindicator', () => require('@nativescript-community/ui-activityindicator').ActivityIndicator, null, {}, { override: true });
    registerNativeViewElement('progress', () => require('@nativescript-community/ui-progress').Progress, null, {}, { override: true });
    registerNativeViewElement('mdcardview', () => require('@nativescript-community/ui-card').Card);
    registerNativeViewElement('slider', () => require('@nativescript-community/ui-slider').Slider, null, {}, { override: true });
    registerNativeViewElement('switch', () => require('@nativescript-community/ui-switch').Switch, null, {}, { override: true });
    registerNativeViewElement('textfield', () => require('@nativescript-community/ui-textfield').TextField, null, {}, { override: true });
    registerNativeViewElement('textview', () => require('@nativescript-community/ui-textview').TextView, null, {}, { override: true });
    registerNativeViewElement('lineChart', () => require('@nativescript-community/ui-chart').LineChart);
    // the view class, from the surface API: the app imports nothing else from the plugin
    registerNativeViewElement('massifmap', () => require('@nativescript-community/ui-massifmaps/api').mapViewClass());
    registerNativeViewElement('canvasview', () => require('@nativescript-community/ui-canvas').CanvasView);
    registerNativeViewElement('line', () => require('@nativescript-community/ui-canvas/shapes').Line);
    registerNativeViewElement('circle', () => require('@nativescript-community/ui-canvas/shapes').Circle);
    registerNativeViewElement('rectangle', () => require('@nativescript-community/ui-canvas/shapes').Rectangle);
    registerNativeViewElement('text', () => require('@nativescript-community/ui-canvas/shapes').Text);
    registerNativeViewElement('canvaslabel', () => require('@nativescript-community/ui-canvaslabel').CanvasLabel);
    registerNativeViewElement('cspan', () => require('@nativescript-community/ui-canvaslabel').Span);
    registerNativeViewElement('cgroup', () => require('@nativescript-community/ui-canvaslabel').Group);
    // registerNativeViewElement('svgview', () => require('@nativescript-community/ui-svg').SVGView);
    // registerNativeViewElement('svg', () => require('@nativescript-community/ui-svg').SVG);
    registerNativeViewElement('bottomsheet', () => require('~/components/common/PersistentBottomSheet').PersistentBottomSheet);
    registerNativeViewElement('gesturerootview', () => require('@nativescript-community/gesturehandler').GestureRootView);
    registerNativeViewElement('symbolshape', () => require('~/components/common/SymbolShape').default);
    registerNativeViewElement('awebview', () => require('@nativescript-community/ui-webview').AWebView);
    registerNativeViewElement('cameraview', () => require('@nativescript-community/ui-cameraview').CameraView);
    registerNativeViewElement('checkbox', () => require('@nativescript-community/ui-checkbox').CheckBox);
    registerNativeViewElement('lottie', () => require('@nativescript-community/ui-lottie').LottieView);
    CollectionViewElement.register();
    SwipeMenuElement.register();
    PagerElement.register();
    if (__IOS__ && PLAY_STORE_BUILD) {
        import('@shared/utils/inapp-purchase').then((r) => r.init());
    }

    // DrawerElement.register();

    // Trace.addCategories(Trace.categories.Layout);
    // Trace.addCategories(Trace.categories.Transition);
    // Trace.addCategories(Trace.categories.Animation);
    // Trace.addCategories(ChartTraceCategory);
    // Trace.enable();

    themer.createShape('round', {
        cornerFamily: 'rounded' as any,
        cornerSize: {
            value: 0.5,
            unit: '%'
        }
    });
    themer.createShape('none', {
        cornerFamily: 'rounded' as any,
        cornerSize: {
            value: 0,
            unit: '%'
        }
    });
    themer.createShape('medium', {
        cornerFamily: 'rounded' as any,
        cornerSize: 12
    });

    themer.createShape('small', {
        cornerFamily: 'rounded' as any,
        cornerSize: 8
    });

    // we need to instantiate it to "start" it
    const bgService = getBGServiceInstance();
    Application.on(Application.launchEvent, () => {
        // on iOS the colors must exist before the root view is created, which happens right after this event
        if (__IOS__) {
            startThemeHelper();
        }
        networkService.start();
        bgService.start();
        startWindowHelper({ startWidth: 1200, startHeight: 800 });
    });
    Application.on(Application.exitEvent, () => {
        networkService.stop();
        bgService.stop();
    });

    sharedInit();

    // an error thrown while creating the root view is swallowed by the native launch callback: the app stays blank without a log
    const run = Application.run.bind(Application);
    Application.run = (entry) => {
        if (typeof entry === 'object' && entry.create) {
            const { create } = entry;
            return run({
                ...entry,
                create: () => {
                    try {
                        return create();
                    } catch (error) {
                        console.error('root view creation failed', error, error.stack);
                        throw error;
                    }
                }
            });
        }
        return run(entry);
    };

    svelteNative(Map, {});
} catch (error) {
    console.error(error, error.stack);
}
