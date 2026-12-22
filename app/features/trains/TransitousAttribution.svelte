<script lang="ts">
    // Transitous asks to be credited wherever its data is shown: every screen that uses it ends with this line. Before the credit, what the
    // times are: the live dot says they are real time, the clock that they are the timetable (`live` null: nothing to say)
    import { lc } from '~/helpers/locale';
    import { sheetListPadding } from '~/components/ui/metrics';
    import { openURL } from '~/utils/ui/index.common';
    import { colors, fonts, windowInset } from '~/variables';

    /** said before the credit, eg that the times are only the schedule */
    export let note: string = null;
    /** the glyph before the note: the live dot, or a clock for the timetable */
    export let live: boolean = null;

    $: ({ colorOnSurfaceVariant, colorPrimary } = $colors);
</script>

<!-- with a note the credit takes two fifths of the line and wraps, without it the credit is alone at the right -->
<gridlayout class="transit-footer" columns={note ? 'auto,3*,2*' : 'auto,0,*'} paddingBottom={sheetListPadding($windowInset.bottom)} {...$$restProps}>
    <label
        class="transit-footer-glyph"
        color={live ? colorPrimary : colorOnSurfaceVariant}
        fontFamily={live ? $fonts.phf : $fonts.ph}
        text={live ? 'phf-broadcast' : 'ph-clock'}
        visibility={note && live !== null ? 'visible' : 'collapse'} />
    <label class="transit-footer-note" col={1} text={note ?? ''} textWrap={true} visibility={note ? 'visible' : 'collapse'} />
    <label class="transit-footer-credit" col={2} text={lc('transitous_attribution')} textWrap={true} on:tap={() => openURL('https://transitous.org')} />
</gridlayout>
