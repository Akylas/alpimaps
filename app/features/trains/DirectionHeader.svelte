<script lang="ts">
    // The header of a page of the transit sheet that is about a line (COMPONENTS.md, "Sheet with pages"): the back arrow, the line's chip,
    // a title and the line under it (where it goes, where it comes from), and a button to go the other way, dimmed when the line only runs one way.
    import { SHEET_HANDLE_SPACE } from '~/components/ui/metrics';
    import { lc } from '~/helpers/locale';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import LineChip from '~/features/trains/LineChip.svelte';
    import type { StopLine } from '~/features/trains/lines';

    export let line: StopLine;
    export let title: string = null;
    export let subtitle: string = null;
    export let onBack: () => void = null;
    /** the line runs both ways */
    export let swappable = false;
    export let onSwap: () => void = null;
</script>

<gridlayout class="ui-page-header" columns="auto,auto,*,auto" marginTop={SHEET_HANDLE_SPACE} {...$$restProps}>
    <RoundButton class="ui-page-back" accessibilityLabel={lc('back')} icon="ph-arrow-left" size="bar" visibility={onBack ? 'visible' : 'collapse'} onTap={() => onBack?.()} />
    <LineChip name={line.shortName || line.longName} col={1} color={line.color} fontSize={14} height={26} marginLeft={onBack ? 8 : 0} mode={line.mode} textColor={line.textColor} />
    <stacklayout class="ui-page-titles line" col={2} verticalAlignment="middle">
        <label class="ui-page-title" lineBreak="end" maxLines={1} text={title ?? ''} />
        <label class="ui-page-subtitle" lineBreak="end" maxLines={1} text={subtitle ?? ''} visibility={subtitle ? 'visible' : 'collapse'} />
    </stacklayout>
    <RoundButton accessibilityLabel={lc('swap_places')} col={3} disabled={!swappable} icon="ph-arrows-down-up" plain={true} size="bar" onTap={() => swappable && onSwap?.()} />
</gridlayout>
