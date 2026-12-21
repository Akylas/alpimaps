<script lang="ts">
    // The search field of a page or a sheet: a plain filled bar with a magnifier and a clear button. The text goes to `onChange`, and the
    // caller can set it with `bind:text`. `floating`: drawn on the surface of the map controls, as over the map. `loading` swaps the clear
    // button for a spinner.
    import { AccessibilityRole } from '@nativescript/core';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { TextField } from '@nativescript/core';
    import { lc } from '~/helpers/locale';
    import { fonts } from '~/variables';
    import Surface from './Surface.svelte';
    import { classes } from './classes';

    export let hint: string;
    export let text = '';
    export let floating = false;
    export let loading = false;
    export let onChange: (text: string) => void = null;
    export let onReturn: () => void = null;
    let className: string = null;
    export { className as class };

    let field: NativeViewElementNode<TextField>;

    export function focus() {
        field?.nativeView.focus();
    }

    export function clearFocus() {
        field?.nativeView.clearFocus();
    }

    function change(value: string) {
        text = value ?? '';
        onChange?.(text);
    }
</script>

<Surface class={classes('ui-searchfield', !floating && 'filled', className)} columns="auto,*,auto,auto" kind={floating ? 'floating' : 'card'} shape={floating ? 'capsule' : null} {...$$restProps}>
    <label class="ui-searchfield-icon" fontFamily={$fonts.ph} text="ph-magnifying-glass" />
    <textfield
        bind:this={field}
        class="ui-searchfield-text"
        autocapitalizationType="none"
        autocorrect={false}
        col={1}
        floating={false}
        {hint}
        placeholder={hint}
        returnKeyType="search"
        {text}
        variant="none"
        verticalTextAlignment="center"
        on:returnPress={() => onReturn?.()}
        on:textChange={(event) => change(event['value'])}
    />
    <activityindicator busy={true} col={2} height={20} margin="0 8" visibility={loading ? 'visible' : 'collapse'} width={20} />
    <label
        class="ui-searchfield-icon"
        accessibilityLabel={lc('clear')}
        accessibilityRole={AccessibilityRole.Button}
        col={3}
        fontFamily={$fonts.ph}
        text="ph-x"
        visibility={text.length && !loading ? 'visible' : 'collapse'}
        on:tap={() => change('')}
    />
</Surface>
