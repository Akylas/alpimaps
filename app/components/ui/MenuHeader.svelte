<script lang="ts">
    // The header of a popover menu (COMPONENTS.md, "Popover menus"): the tile with the glyph of what the menu is for, its title and one line of
    // context. Without a title it is not there. In a sub menu a back arrow replaces the tile, and a tap on the header goes back.
    import { fonts } from '~/variables';

    export let title: string;
    export let subtitle: string = null;
    export let icon: string = null;
    export let iconFontFamily: string = null;
    /** the menu was opened from another one */
    export let back = false;
    export let onBack: () => void = null;
</script>

<gridlayout class="ui-menu-header" columns="auto,*" visibility={title ? 'visible' : 'collapse'} on:tap={() => back && onBack?.()}>
    <label class="ui-menu-back" fontFamily={$fonts.ph} text="ph-caret-left" verticalAlignment="middle" visibility={back ? 'visible' : 'collapse'} />
    <label class="ui-menu-tile" fontFamily={iconFontFamily ?? $fonts.ph} text={icon ?? ''} verticalAlignment="middle" visibility={!back && icon ? 'visible' : 'collapse'} />
    <stacklayout col={1} verticalAlignment="middle">
        <label class="ui-menu-title" lineBreak="end" maxLines={1} text={title ?? ''} />
        <label class="ui-menu-subtitle" lineBreak="end" maxLines={1} text={subtitle ?? ''} visibility={subtitle ? 'visible' : 'collapse'} />
    </stacklayout>
</gridlayout>
