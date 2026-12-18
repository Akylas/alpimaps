<script lang="ts">
    // A text field of a form. iOS: its label over a filled field. Android and e-ink: the outlined field whose label sits on its border.
    // `multiline` is a text area. `onTap` is for a field that is not typed in but picked (the address).
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { TextField } from '@nativescript-community/ui-textfield';
    import { Utils } from '@nativescript/core';
    import { classes } from './classes';

    export let label: string;
    export let text: string = null;
    export let multiline = false;
    export let editable = true;
    export let onChange: (text: string) => void = null;
    export let onTap: (event) => void = null;
    let className: string = null;
    export { className as class };

    let focused = false;
    let field: NativeViewElementNode<TextField>;

    function blur() {
        Utils.dismissSoftInput(field?.nativeView?.nativeViewProtected);
    }
    $: fieldClass = classes('ui-field-input', multiline && 'multiline', focused && 'focused', !editable && 'readonly');
</script>

<stacklayout class={classes('ui-field', className)} {...$$restProps}>
    {#if __IOS__}
        <label class="ui-field-label" text={label} />
    {/if}
    {#if multiline}
        <textview
            bind:this={field}
            class={fieldClass}
            hint={label}
            placeholder={label}
            returnKeyType="done"
            {text}
            variant={__IOS__ ? 'none' : 'outline'}
            on:blur={() => (focused = false)}
            on:focus={() => (focused = true)}
            on:returnPress={blur}
            on:textChange={(event) => onChange?.(event['value'])} />
    {:else}
        <textfield
            bind:this={field}
            class={fieldClass}
            {editable}
            floating={!__IOS__}
            hint={label}
            placeholder={label}
            returnKeyType="done"
            {text}
            variant={__IOS__ ? 'none' : 'outline'}
            on:blur={() => (focused = false)}
            on:focus={() => (focused = true)}
            on:returnPress={blur}
            on:tap={(event) => onTap?.(event)}
            on:textChange={(event) => onChange?.(event['value'])} />
    {/if}
</stacklayout>
