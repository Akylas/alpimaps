<script lang="ts">
    // Pages that slide inside one sheet (COMPONENTS.md, "Sheet with pages"): the root page, and the ones pushed on it. A page that opens
    // comes in from the right while the one below leaves to the left and fades; closing slides it back. Every page is as big as the
    // stack, so the sheet keeps one height. `back` (Android: the system back) pops the top page, and a swipe from the left edge
    // does, the page following the finger. The page content is the default slot, told which page it is and how to push and go back.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { PanEdge } from '@nativescript-community/gesturehandler';
    import { CoreTypes, GestureStateTypes, type GridLayout, type PanGestureEventData } from '@nativescript/core';
    import { tick } from 'svelte';
    import { screenWidthDips } from '~/variables';
    import { reducedMotion } from './motion';
    import { type PageSlide, type PageSpec, incomingSlide, outgoingSlide, shouldGoBack, slideProgress } from './pageSlide';

    export let root: PageSpec;

    const SLIDE_DURATION = 260;
    // a swipe back starts within 44 of the left of the stack (the iOS 26 sheet floats off the screen edge, so the system's edge swipe never sees it), and goes right
    const EDGE_SWIPE = { startEdges: PanEdge.LEFT, startEdgeWidth: 44, activeOffsetXEnd: 20, failOffsetYStart: -30, failOffsetYEnd: 30 };
    interface Entry {
        key: number;
        page: PageSpec;
    }
    let entries: Entry[] = [{ key: 0, page: root }];
    // the pages the user sees as open: the one that slides out is still drawn, no longer open
    let open = [0];
    let nextKey = 1;
    let busy = false;
    const views = new Map<number, GridLayout>();
    const mountWaiters = new Map<number, (view: GridLayout) => void>();
    const MOUNT_TIMEOUT = 1000;
    let holder: NativeViewElementNode<GridLayout>;

    function pageWidth() {
        return holder?.nativeView.getActualSize().width || screenWidthDips;
    }
    function apply(view: GridLayout, slide: PageSlide) {
        view.translateX = slide.translateX;
        view.opacity = slide.opacity;
    }
    async function slideTo(view: GridLayout, slide: PageSlide) {
        if (reducedMotion()) {
            apply(view, slide);
            return;
        }
        await view.animate({ translate: { x: slide.translateX, y: 0 }, opacity: slide.opacity, duration: SLIDE_DURATION, curve: CoreTypes.AnimationCurve.easeInOut });
    }

    // a page that comes in starts off screen: set before it is first drawn
    function register(node: NativeViewElementNode<GridLayout>, key: number) {
        views.set(key, node.nativeView);
        mountWaiters.get(key)?.(node.nativeView);
        if (key !== 0) {
            apply(node.nativeView, incomingSlide(0, pageWidth()));
        }
        return {
            destroy() {
                views.delete(key);
            }
        };
    }

    // a heavy page can mount a moment after the update that adds it
    function mounted(key: number) {
        const view = views.get(key);
        if (view) {
            return view;
        }
        return new Promise<GridLayout>((resolve) => {
            const timer = setTimeout(() => {
                mountWaiters.delete(key);
                resolve(null);
            }, MOUNT_TIMEOUT);
            mountWaiters.set(key, (found) => {
                clearTimeout(timer);
                mountWaiters.delete(key);
                resolve(found);
            });
        });
    }

    export function canGoBack() {
        return open.length > 1;
    }

    export async function push(page: PageSpec) {
        if (busy) {
            return;
        }
        busy = true;
        try {
            const below = views.get(open[open.length - 1]);
            const key = nextKey++;
            entries = [...entries, { key, page }];
            open = [...open, key];
            await tick();
            const entering = await mounted(key);
            if (!entering) {
                // the page did not mount: leave the stack as it was
                closeTop();
                return;
            }
            const width = pageWidth();
            await Promise.all([slideTo(entering, incomingSlide(1, width)), slideTo(below, outgoingSlide(1, width))]);
            // out of the layout, so it takes no touch and no room
            below.visibility = 'collapse';
        } finally {
            busy = false;
        }
    }

    // the page that slid out is no longer drawn
    function closeTop() {
        const top = open[open.length - 1];
        entries = entries.filter((entry) => entry.key !== top);
        open = open.slice(0, -1);
    }

    /** Goes back one page. Says whether there was a page to go back to: the system back is then handled. */
    export function back() {
        if (open.length < 2) {
            return false;
        }
        pop();
        return true;
    }

    export async function pop() {
        if (busy || open.length < 2) {
            return;
        }
        busy = true;
        try {
            const top = views.get(open[open.length - 1]);
            const below = views.get(open[open.length - 2]);
            below.visibility = 'visible';
            const width = pageWidth();
            await Promise.all([slideTo(top, incomingSlide(0, width)), slideTo(below, outgoingSlide(0, width))]);
            closeTop();
        } finally {
            busy = false;
        }
    }

    // the swipe from the left edge: the pages follow the finger, then settle where it let go
    let swiping: { top: GridLayout; below: GridLayout } = null;
    function beginSwipe() {
        if (busy || open.length < 2) {
            return false;
        }
        busy = true;
        swiping = { top: views.get(open[open.length - 1]), below: views.get(open[open.length - 2]) };
        swiping.below.visibility = 'visible';
        return true;
    }
    function moveSwipe(offset: number) {
        const width = pageWidth();
        const progress = slideProgress(offset, width);
        apply(swiping.top, incomingSlide(progress, width));
        apply(swiping.below, outgoingSlide(progress, width));
    }
    async function endSwipe(offset: number, velocity: number) {
        const { top, below } = swiping;
        const width = pageWidth();
        try {
            if (shouldGoBack(offset, velocity, width)) {
                await Promise.all([slideTo(top, incomingSlide(0, width)), slideTo(below, outgoingSlide(0, width))]);
                closeTop();
            } else {
                await Promise.all([slideTo(top, incomingSlide(1, width)), slideTo(below, outgoingSlide(1, width))]);
                below.visibility = 'collapse';
            }
        } finally {
            swiping = null;
            busy = false;
        }
    }

    // null until the swipe has begun: whether it is followed is decided once
    let tracking: boolean = null;
    function hasVelocity(event: PanGestureEventData): event is PanGestureEventData & { extraData: { velocityX: number } } {
        return 'extraData' in event;
    }
    function onPan(event: PanGestureEventData) {
        switch (event.state) {
            case GestureStateTypes.changed:
                if (tracking === null) {
                    tracking = beginSwipe();
                }
                if (tracking) {
                    moveSwipe(event.deltaX);
                }
                break;
            case GestureStateTypes.ended:
                if (tracking) {
                    endSwipe(event.deltaX, hasVelocity(event) ? event.extraData.velocityX : 0);
                }
                tracking = null;
                break;
            case GestureStateTypes.cancelled:
                if (tracking) {
                    endSwipe(0, 0);
                }
                tracking = null;
                break;
        }
    }
</script>

<gridlayout bind:this={holder} {...$$restProps} panGestureOptions={EDGE_SWIPE} on:pan={onPan}>
    {#each entries as entry, index (entry.key)}
        <gridlayout use:register={entry.key}>
            <slot back={index > 0 ? back : null} page={entry.page} {push} />
        </gridlayout>
    {/each}
</gridlayout>
