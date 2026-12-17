<script lang="ts">
    // The header of a page of a sheet with pages (COMPONENTS.md, "Sheet with pages"): the 40 round back arrow (none on the root page), the title,
    // one grey line under it, and the actions of the page at the right (the default slot). It starts under the handle of the sheet.
    import { SHEET_HANDLE_SPACE } from './metrics';
    import RoundButton from './RoundButton.svelte';

    export let title: string;
    export let subtitle: string = null;
    /** the arrow goes back one page; a root page has none */
    export let onBack: () => void = null;
</script>

<gridlayout class="ui-page-header" columns="auto,*,auto" marginTop={SHEET_HANDLE_SPACE} {...$$restProps}>
    <RoundButton class="ui-page-back" icon="ph-arrow-left" size="bar" visibility={onBack ? 'visible' : 'collapse'} onTap={() => onBack?.()} />
    <stacklayout class={onBack ? 'ui-page-titles back' : 'ui-page-titles'} col={1} verticalAlignment="middle">
        <label class="ui-page-title" lineBreak="end" maxLines={1} text={title} />
        <label class="ui-page-subtitle" lineBreak="middle" maxLines={1} text={subtitle ?? ''} visibility={subtitle ? 'visible' : 'collapse'} />
    </stacklayout>
    <slot />
</gridlayout>
