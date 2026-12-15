<script lang="ts">
    // A row of a group (UX rules 13, 16, 18): icon, title, one line saying what is inside, the current value as a
    // chip, and at the end either a control in the slot (a switch) or a chevron, never both.
    import { fonts } from '~/variables';
    import { type RowPosition, classes } from './classes';

    export let title: string;
    export let subtitle: string = null;
    export let icon: string = null;
    export let iconFontFamily: string = null;
    export let value: string = null;
    /** the value opens a menu */
    export let menu = false;
    /** the row opens a page */
    export let chevron = false;
    /** from `rowPosition`: Android rounds the ends of a group, iOS drops the separator under the last row */
    export let position: RowPosition = 'middle';
    export let onTap: (event) => void = null;
    export let onLongPress: (event) => void = null;
    let className: string = null;
    export { className as class };

    $: rowClass = classes('ui-row', position, className);
    $: separated = position === 'first' || position === 'middle';
</script>

<gridlayout class={rowClass} columns="auto,*,auto,auto" {...$$restProps} on:tap={(event) => onTap?.(event)} on:longPress={(event) => onLongPress?.(event)}>
    <!-- always there, collapsed when empty: a row in a list template keeps its structure from one item to the next -->
    <label class="ui-row-icon" fontFamily={iconFontFamily ?? $fonts.mdi} text={icon ?? ''} visibility={icon ? 'visible' : 'collapse'} />
    <stacklayout col={1} verticalAlignment="middle">
        <label class="ui-row-title" text={title} />
        <label class="ui-row-subtitle" text={subtitle ?? ''} visibility={subtitle ? 'visible' : 'collapse'} />
    </stacklayout>
    <label class="ui-row-value" col={2} visibility={value ? 'visible' : 'collapse'}>
        <span text={value ?? ''} />
        <span fontFamily={$fonts.mdi} text={menu ? ' mdi-menu-down' : ''} />
    </label>
    <gridlayout col={3} verticalAlignment="middle">
        <slot />
        <label class="ui-row-chevron" fontFamily={$fonts.mdi} text="mdi-chevron-right" visibility={chevron ? 'visible' : 'collapse'} />
    </gridlayout>
    <absolutelayout class="ui-row-separator" colSpan={4} visibility={separated ? 'visible' : 'collapse'} />
</gridlayout>
