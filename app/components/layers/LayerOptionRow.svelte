<script lang="ts">
    // One option of a layer, drawn like a setting of the profile popover: a slider (`SettingRow`), a switch, a choice (a segmented bar for up to
    // three values, else a chip that opens a menu), or a colour. A dot and an arrow back say the layer has a value of its own.
    import { AccessibilityRole, Color } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import { HorizontalPosition, VerticalPosition } from '@nativescript-community/ui-popover';
    import Segmented from '~/components/ui/Segmented.svelte';
    import SettingRow from '~/components/ui/SettingRow.svelte';
    import { lc } from '~/helpers/locale';
    import type { LayerOption } from '~/mapModules/CustomLayersModule';
    import { pickColor } from '~/utils/utils';
    import { showActionMenu } from '~/utils/ui/index.common';
    import { fonts } from '~/variables';
    import { type OptionStore, formatOptionValue, optionCaptions, optionPosition } from './layerSettings';

    export let name: string;
    export let option: LayerOption;
    export let store: OptionStore;
    export let title: string;

    $: overridden = store.overridden;
    $: captions = optionCaptions(name, option);

    function toColor(value: unknown) {
        try {
            return typeof value === 'string' && value ? new Color(value) : null;
        } catch {
            return null;
        }
    }
    async function pick() {
        try {
            const newColor = await pickColor(toColor($store));
            if (newColor) {
                store.set(newColor.hex);
            }
        } catch (error) {
            showError(error);
        }
    }
    async function pickChoice(event) {
        const picked = await showActionMenu(
            { title, icon: 'ph-sliders-horizontal', actions: option.values.map((value) => ({ id: value, name: value.toLowerCase(), checked: value === $store })) },
            { anchor: event.object, horizPos: HorizontalPosition.ALIGN_RIGHT, vertPos: VerticalPosition.BELOW }
        );
        if (picked) {
            store.set(picked.id);
        }
    }
</script>

{#if option.type === 'enum' && option.values.length <= 3}
    <gridlayout class="layer-option" columns="*,auto" rows="auto,auto">
        <label class="ui-srow-title" text={title} />
        <label
            class="ui-srow-reset"
            accessibilityLabel={lc('reset')}
            accessibilityRole={AccessibilityRole.Button}
            col={1}
            fontFamily={$fonts.ph}
            text="ph-arrow-counter-clockwise"
            visibility={$overridden ? 'visible' : 'collapse'}
            on:tap={() => store.reset()}
        />
        <Segmented colSpan={2} marginTop={8} onChange={(value) => store.set(`${value}`)} options={option.values.map((value) => ({ value, title: value.toLowerCase() }))} row={1} value={`${$store}`} />
    </gridlayout>
{:else if option.type === 'enum'}
    <gridlayout class="layer-option inline" columns="*,auto,auto" on:tap={pickChoice}>
        <label class="ui-srow-title" text={title} />
        <label
            class="ui-srow-reset"
            accessibilityLabel={lc('reset')}
            accessibilityRole={AccessibilityRole.Button}
            col={1}
            fontFamily={$fonts.ph}
            text="ph-arrow-counter-clockwise"
            visibility={$overridden ? 'visible' : 'collapse'}
            on:tap={() => store.reset()}
        />
        <label class="ui-chip ui-srow-value" col={2}>
            <span text={`${$store}`.toLowerCase()} />
            <span fontFamily={$fonts.ph} text=" ph-caret-down" />
        </label>
    </gridlayout>
{:else if option.type === 'color'}
    <gridlayout class="layer-option inline" columns="*,auto,auto,auto" on:longPress={() => store.reset()} on:tap={pick}>
        <label class="ui-srow-title" text={title} />
        <label
            class="ui-srow-reset"
            accessibilityLabel={lc('reset')}
            accessibilityRole={AccessibilityRole.Button}
            col={1}
            fontFamily={$fonts.ph}
            text="ph-arrow-counter-clockwise"
            visibility={$overridden ? 'visible' : 'collapse'}
            on:tap={() => store.reset()}
        />
        <absolutelayout class="layer-swatch" backgroundColor={toColor($store)} col={2} />
        <label class="ui-chip ui-srow-value" col={3} text={`${$store}`.toUpperCase()} />
    </gridlayout>
{:else if option.type === 'switch'}
    <SettingRow checked={!!$store} changed={$overridden} compact {title} onReset={() => store.reset()} onSwitch={(checked) => store.set(checked)} />
{:else}
    <SettingRow
        captionLeft={captions.left}
        captionRight={captions.right}
        changed={$overridden}
        compact
        defaultPosition={optionPosition(option, Number(option.default))}
        slider={{ min: option.min, max: option.max, step: option.step, value: Number($store) }}
        {title}
        valueText={formatOptionValue(name, option, Number($store))}
        onReset={() => store.reset()}
        onSlide={(value) => store.set(value)}
    />
{/if}
