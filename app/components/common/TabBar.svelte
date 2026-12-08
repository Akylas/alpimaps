<script context="module" lang="ts">
    export const TAB_BAR_HEIGHT = 54;
</script>

<script lang="ts">
    // equal width tabs, the icon over a label: never scrolling, so every tab is in sight
    import { isEInk } from '~/helpers/theme';
    import { colors, fonts } from '~/variables';

    export let tabs: { id: string; title: string; icon: string }[];
    export let selected: string;
    export let onSelect: (id: string) => void;

    let { colorOnPrimaryContainer, colorOnSurface, colorOnSurfaceVariant, colorPrimary } = $colors;
    $: ({ colorOnPrimaryContainer, colorOnSurface, colorOnSurfaceVariant, colorPrimary } = $colors);
</script>

<gridlayout columns={tabs.map(() => '*').join(',')} {...$$restProps}>
    {#each tabs as tab, index (tab.id)}
        {@const active = tab.id === selected}
        <!-- the underline is a view of its own: a one-sided border breaks when it changes -->
        <gridlayout col={index} height={TAB_BAR_HEIGHT} rippleColor={colorPrimary} rows="*,auto" on:tap={() => onSelect(tab.id)}>
            <label color={active ? (isEInk ? colorOnSurface : colorOnPrimaryContainer) : colorOnSurfaceVariant} maxLines={2} textAlignment="center" verticalTextAlignment="center">
                <span fontFamily={$fonts.mdi} fontSize={22} text={tab.icon} />
                <span fontSize={12} fontWeight={active ? 'bold' : 'normal'} text={'\n' + tab.title} />
            </label>
            <gridlayout backgroundColor={active ? (isEInk ? colorOnSurface : colorPrimary) : 'transparent'} height={isEInk ? 4 : 3} margin="0 12" row={1} />
        </gridlayout>
    {/each}
</gridlayout>
