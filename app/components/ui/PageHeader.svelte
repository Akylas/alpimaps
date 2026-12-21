<script lang="ts">
    // The header of a page of a sheet with pages (COMPONENTS.md, "Sheet with pages"): the 40 round back arrow (none on the root page), an optional
    // 40 icon tile before the title (the stop and station pages), the title, one grey line under it, and the actions of the page at the right
    // (the default slot, `col={2}`). It starts under the handle of the sheet.
    import { lc } from '~/helpers/locale';
    import { fonts } from '~/variables';
    import { SHEET_HANDLE_SPACE } from './metrics';
    import RoundButton from './RoundButton.svelte';

    export let title: string;
    export let subtitle: string = null;
    /** a filled Phosphor glyph (`phf-bus`) in a tinted tile before the title */
    export let icon: string = null;
    /** the arrow goes back one page; a root page has none */
    export let onBack: () => void = null;
</script>

<gridlayout class="ui-page-header" columns="auto,*,auto" marginTop={SHEET_HANDLE_SPACE} {...$$restProps}>
    <RoundButton class="ui-page-back" accessibilityLabel={lc('back')} icon="ph-arrow-left" size="bar" visibility={onBack ? 'visible' : 'collapse'} onTap={() => onBack?.()} />
    <gridlayout col={1} columns="auto,*">
        <label class="ui-page-icon" fontFamily={$fonts.phf} text={icon ?? ''} visibility={icon ? 'visible' : 'collapse'} />
        <stacklayout class={icon ? 'ui-page-titles icon' : onBack ? 'ui-page-titles back' : 'ui-page-titles'} col={1} verticalAlignment="middle">
            <label class="ui-page-title" lineBreak="end" maxLines={1} text={title} />
            <label class="ui-page-subtitle" lineBreak="middle" maxLines={1} text={subtitle ?? ''} visibility={subtitle ? 'visible' : 'collapse'} />
        </stacklayout>
    </gridlayout>
    <slot />
</gridlayout>
