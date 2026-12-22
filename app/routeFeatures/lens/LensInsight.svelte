<script lang="ts">
    // the 40 dp row under the lens bar: the focused section with its steppers, else the headline
    import { AccessibilityRole } from '@nativescript/core';
    import { createEventDispatcher } from '@shared/utils/svelte/ui';
    import Chip from '~/components/common/Chip.svelte';
    import Button from '~/components/ui/Button.svelte';
    import { lc } from '~/helpers/locale';
    import type { LensHeadline } from '~/routeFeatures/registry';
    import { colors, fonts } from '~/variables';

    export let headline: LensHeadline = null;
    /** a `›` after the headline: there is more to read behind it */
    export let more = false;
    export let focus: { text: string } = null;

    // no payload: the listener gets `undefined`
    interface $$Events {
        previous: undefined;
        next: undefined;
        clearFocus: undefined;
        more: undefined;
    }
    const dispatch = createEventDispatcher<$$Events>();
    let { colorFill, colorPrimary, colorSurfaceContainerHigh } = $colors;
    $: ({ colorFill, colorPrimary, colorSurfaceContainerHigh } = $colors);

    // the fill of a fact with no wash of its own: the system fill on iOS, a container step on Android
    $: neutralFill = __ANDROID__ ? colorSurfaceContainerHigh : colorFill;
</script>

<gridlayout height={40} {...$$restProps}>
    {#if focus}
        <gridlayout columns="40,*,40,40">
            <label
                class="lens-step"
                allowRepeatTaps={true}
                accessibilityLabel={lc('previous')}
                accessibilityRole={AccessibilityRole.Button}
                fontFamily={$fonts.ph}
                text="ph-caret-left"
                on:tap={() => dispatch('previous')}
            />
            <label class="lens-focus-title" col={1} lineBreak="end" maxLines={1} text={focus.text} />
            <label
                class="lens-step"
                allowRepeatTaps={true}
                accessibilityLabel={lc('next')}
                accessibilityRole={AccessibilityRole.Button}
                col={2}
                fontFamily={$fonts.ph}
                text="ph-caret-right"
                on:tap={() => dispatch('next')}
            />
            <label
                class="lens-step close"
                accessibilityLabel={lc('close')}
                accessibilityRole={AccessibilityRole.Button}
                col={3}
                fontFamily={$fonts.ph}
                text="ph-x"
                on:tap={() => dispatch('clearFocus')}
            />
        </gridlayout>
    {:else if headline}
        <gridlayout columns="*,auto" padding="0 12" rippleColor={colorPrimary} on:tap={() => more && !headline.action && dispatch('more')}>
            <!-- the facts as chips, as the weather card draws them: an icon, a bold figure and its unit, washed by what they are about -->
            <stacklayout orientation="horizontal" verticalAlignment="middle">
                {#each headline.facts as fact}
                    <Chip
                        alert={fact.alert}
                        bar={fact.bar ?? null}
                        color={fact.color}
                        icon={fact.icon}
                        iconColor={fact.iconColor}
                        label={fact.label}
                        marginTop={0}
                        note={fact.note}
                        text={fact.text}
                        tint={fact.tint ?? (fact.color || fact.iconColor ? null : neutralFill)}
                        unit={fact.unit}
                        value={fact.value}
                    />
                {/each}
            </stacklayout>
            {#if headline.action}
                <Button col={1} kind="tonal" label={headline.action.label} marginLeft={8} size="small" verticalAlignment="middle" onTap={headline.action.run} />
            {:else if more}
                <label class="lens-more" col={1} fontFamily={$fonts.ph} text="ph-caret-right" />
            {/if}
        </gridlayout>
    {/if}
</gridlayout>
