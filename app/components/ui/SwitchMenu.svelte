<script lang="ts">
    // A popover menu of switches (COMPONENTS.md, "Popover menus"): the header of `ActionMenu`, then rows with an optional icon tile, a title,
    // one line of what it does and the system's switch. It stays open while the switches are turned. The panel is the system's on iOS
    // (see `_action-menu.scss`).
    import { fonts } from '~/variables';
    import { MENU_WIDTH_ITEM } from './menuLayout';

    export let title: string;
    export let subtitle: string = null;
    export let icon: string = null;
    export let switches: { id: string; title: string; subtitle?: string; icon?: string; value: boolean }[];
    export let onToggle: (id: string, value: boolean) => void;
</script>

<gesturerootview columns="auto" ios:iosIgnoreSafeArea={true} rows="auto">
    <stacklayout class="ui-menu" width={MENU_WIDTH_ITEM}>
        <gridlayout class="ui-menu-header" columns="auto,*">
            <label class="ui-menu-tile" fontFamily={$fonts.ph} text={icon ?? ''} verticalAlignment="middle" visibility={icon ? 'visible' : 'collapse'} />
            <stacklayout col={1} verticalAlignment="middle">
                <label class="ui-menu-title" lineBreak="end" maxLines={1} text={title} />
                <label class="ui-menu-subtitle" lineBreak="end" maxLines={1} text={subtitle ?? ''} visibility={subtitle ? 'visible' : 'collapse'} />
            </stacklayout>
        </gridlayout>
        {#each switches as item (item.id)}
            <gridlayout class="ui-menu-hairline" />
            <gridlayout class="ui-menu-switch" columns="auto,*,auto">
                <label class="ui-menu-switch-icon" fontFamily={$fonts.ph} text={item.icon ?? ''} verticalAlignment="middle" visibility={item.icon ? 'visible' : 'collapse'} />
                <stacklayout col={1} verticalAlignment="middle">
                    <label class="ui-menu-row-title" text={item.title} textWrap={true} />
                    <label class="ui-menu-subtitle" text={item.subtitle ?? ''} textWrap={true} visibility={item.subtitle ? 'visible' : 'collapse'} />
                </stacklayout>
                <switch checked={item.value} col={2} marginLeft={12} verticalAlignment="middle" on:checkedChange={(event) => onToggle(item.id, event.value)} />
            </gridlayout>
        {/each}
    </stacklayout>
</gesturerootview>
