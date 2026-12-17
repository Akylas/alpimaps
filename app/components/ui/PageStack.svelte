<script lang="ts" context="module">
    export interface PageSpec {
        id: string;
        [prop: string]: unknown;
    }
</script>

<script lang="ts">
    // Pages that slide inside one sheet (COMPONENTS.md, "Sheet with pages"): the root page, and the ones pushed on it. A page that opens
    // comes in from the right while the one below leaves to the left and fades; closing slides it back. Every page is as big as the
    // stack, so the sheet keeps one height. `back` (Android: the system back) pops the top page, and on iOS a swipe from the left edge
    // does, the page following the finger. The page content is the default slot, told which page it is and how to push and go back.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { CoreTypes, type GridLayout } from '@nativescript/core';
    import { tick } from 'svelte';
    import { screenWidthDips } from '~/variables';
    import { attachEdgeSwipe } from './edgeSwipe';
    import { reducedMotion } from './motion';
    import { type PageSlide, incomingSlide, outgoingSlide, shouldGoBack, slideProgress } from './pageSlide';

    export let root: PageSpec;

    const SLIDE_DURATION = 260;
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
    let holder: NativeViewElementNode<GridLayout>;
    let removeEdgeSwipe: () => void = null;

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

    // a page with a lot to build is mounted after the update the push waited for (Android): the push waits for its view
    const waiting = new Map<number, (view: GridLayout) => void>();
    function viewOf(key: number) {
        const view = views.get(key);
        return view ? Promise.resolve(view) : new Promise<GridLayout>((resolve) => waiting.set(key, resolve));
    }

    // a page that comes in starts off screen: set before it is first drawn
    function register(node: NativeViewElementNode<GridLayout>, key: number) {
        views.set(key, node.nativeView);
        waiting.get(key)?.(node.nativeView);
        waiting.delete(key);
        if (key !== 0) {
            apply(node.nativeView, incomingSlide(0, pageWidth()));
        }
        return {
            destroy() {
                views.delete(key);
            }
        };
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
            const entering = await viewOf(key);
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

    // the swipe from the left edge (iOS): the pages follow the finger, then settle where it let go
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

    function handleLoaded() {
        removeEdgeSwipe = attachEdgeSwipe(holder.nativeView, { onBegin: beginSwipe, onMove: moveSwipe, onEnd: endSwipe });
    }
    function handleUnloaded() {
        removeEdgeSwipe?.();
        removeEdgeSwipe = null;
    }
</script>

<gridlayout bind:this={holder} {...$$restProps} on:loaded={handleLoaded} on:unloaded={handleUnloaded}>
    {#each entries as entry, index (entry.key)}
        <gridlayout use:register={entry.key}>
            <slot back={index > 0 ? back : null} page={entry.page} {push} />
        </gridlayout>
    {/each}
</gridlayout>
