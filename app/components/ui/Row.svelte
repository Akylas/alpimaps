<script lang="ts">
    // A row of a group (UX rules 13, 16, 18): icon, title, one line saying what is inside, the current value as a
    // chip (plain text before the chevron when the row opens a page), and at the end a control in the slot (a switch) or a chevron, not both on a plain page. `carded`: the row draws
    // its own part of the card, for the rows of a list (a collection view) that cannot sit in a `Section`. The taps are
    // forwarded (`on:tap`, `on:longPress`), and the row listens to the view only for those its parent listens to.
    import { fonts } from '~/variables';
    import { type RowPosition, classes } from './classes';
    import { forwardEvents } from './forwardEvents';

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
    export let carded = false;
    /** picked in a list: tinted, the icon tile turned into a check */
    export let selected = false;
    let className: string = null;
    export { className as class };

    const forward = forwardEvents('tap', 'longPress');

    $: rowClass = classes('ui-row', position, carded && 'carded', selected && 'selected', icon && 'iconed', className);
    $: separated = position === 'first' || position === 'middle';
</script>

<gridlayout class={rowClass} columns="auto,*,auto,auto" {...$$restProps} use:forward>
    <!-- always there, collapsed when empty: a row in a list template keeps its structure from one item to the next -->
    <label class="ui-row-icon" fontFamily={selected ? $fonts.ph : (iconFontFamily ?? $fonts.ph)} text={selected ? 'ph-check' : (icon ?? '')} visibility={icon || selected ? 'visible' : 'collapse'} />
    <stacklayout col={1} verticalAlignment="middle">
        <label class="ui-row-title" text={title} />
        <label class="ui-row-subtitle" text={subtitle ?? ''} visibility={subtitle ? 'visible' : 'collapse'} />
    </stacklayout>
    <label class={classes('ui-row-value', chevron && 'plain')} col={2} visibility={value ? 'visible' : 'collapse'}>
        <span text={value ?? ''} />
        <span fontFamily={$fonts.ph} text={menu ? ' ph-caret-down' : ''} />
    </label>
    <stacklayout col={3} orientation="horizontal" verticalAlignment="middle">
        <slot />
        <label class="ui-row-chevron" fontFamily={$fonts.ph} text="ph-caret-right" visibility={chevron ? 'visible' : 'collapse'} />
    </stacklayout>
    <absolutelayout class="ui-row-separator" colSpan={4} visibility={separated ? 'visible' : 'collapse'} />
</gridlayout>
