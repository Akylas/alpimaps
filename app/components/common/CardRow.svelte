<script lang="ts">
    // a soft rounded row of the options sheet, as the layers sheet draws its items: a leading icon, the content in
    // the default slot, an info glyph that opens `description` under the row, and a `trailing` slot for the control
    import { isEInk } from '~/helpers/theme';
    import { colors, fonts } from '~/variables';

    export let icon: string = null;
    export let description: string = null;
    export let expanded = false;
    export let onInfo: () => void = null;

    let { colorOnSurface, colorOnSurfaceVariant, colorPrimary, colorSurfaceContainer } = $colors;
    $: ({ colorOnSurface, colorOnSurfaceVariant, colorPrimary, colorSurfaceContainer } = $colors);
</script>

<gridlayout
    backgroundColor={colorSurfaceContainer}
    borderColor={isEInk ? colorOnSurface : null}
    borderRadius={12}
    borderWidth={isEInk ? 1 : 0}
    columns="auto,*,auto,auto"
    margin="3 12"
    padding="8 14"
    rippleColor={colorPrimary}
    rows="auto,auto"
    {...$$restProps}
    on:tap
    on:longPress>
    <!-- always there, empty without an icon: a row in a list template must keep its structure from one item to the next -->
    <label class="listIcon" text={icon ?? ''} visibility={icon ? 'visible' : 'collapse'} />
    <slot />
    <label
        col={2}
        color={colorOnSurfaceVariant}
        fontFamily={$fonts.mdi}
        fontSize={20}
        padding="12"
        text="mdi-information-outline"
        verticalAlignment="middle"
        visibility={description ? 'visible' : 'collapse'}
        on:tap={onInfo} />
    <slot name="trailing" />
    <label
        col={1}
        colSpan={3}
        color={colorOnSurfaceVariant}
        fontSize={13}
        paddingBottom={10}
        row={1}
        text={description ?? ''}
        textWrap={true}
        visibility={expanded && description ? 'visible' : 'collapse'} />
</gridlayout>
