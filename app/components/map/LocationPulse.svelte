<script lang="ts">
    // Two rings that pulse out of the locate button when watching starts: three times, about three seconds,
    // then nothing moves again. Not at all when the system asks for less motion. `play` starts it.
    import { Color } from '@nativescript/core';
    import type { GridLayout } from '@nativescript/core';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { reducedMotion } from '~/components/ui/motion';

    /** the button the rings come out of */
    export let size: number;
    export let color: string;

    const RINGS = [
        { grow: 14, alpha: 102, delay: 0 },
        { grow: 28, alpha: 46, delay: 160 }
    ];
    const PULSES = 3;
    const DURATION = 1000;
    const views: NativeViewElementNode<GridLayout>[] = [];

    export async function play() {
        if (reducedMotion()) {
            return;
        }
        await Promise.all(
            RINGS.map(async (ring, index) => {
                const view = views[index].nativeView;
                const scale = (size + ring.grow) / size;
                view.scaleX = view.scaleY = 1;
                view.opacity = 1;
                await view.animate({ scale: { x: scale, y: scale }, opacity: 0, duration: DURATION, delay: ring.delay, iterations: PULSES, curve: 'easeOut' });
                view.opacity = 0;
            })
        );
    }
</script>

{#each RINGS as ring, index}
    <gridlayout
        bind:this={views[index]}
        borderColor={new Color(color).setAlpha(ring.alpha).hex}
        borderRadius={size / 2}
        borderWidth={2}
        height={size}
        horizontalAlignment="center"
        isUserInteractionEnabled={false}
        opacity={0}
        verticalAlignment="middle"
        width={size} />
{/each}
