<script lang="ts">
    // A popover menu of switches (COMPONENTS.md, "Popover menus"): the header of `ActionMenu`, then a setting row (`SettingRow`) for each, with
    // an optional icon tile, a title, one line of what it does and the system's switch. It stays open while the switches are turned. The panel
    // is the system's on iOS (see `_action-menu.scss`).
    import MenuHeader from './MenuHeader.svelte';
    import SettingRow from './SettingRow.svelte';
    import { MENU_WIDTH_ITEM } from './menuLayout';

    export let title: string;
    export let subtitle: string = null;
    export let icon: string = null;
    export let switches: { id: string; title: string; subtitle?: string; icon?: string; value: boolean }[];
    export let onToggle: (id: string, value: boolean) => void;
</script>

<gesturerootview columns="auto" ios:iosIgnoreSafeArea={true} rows="auto">
    <stacklayout class="ui-menu" width={MENU_WIDTH_ITEM}>
        <MenuHeader {icon} {subtitle} {title} />
        {#each switches as item (item.id)}
            <gridlayout class="ui-menu-hairline" />
            <SettingRow checked={item.value} compact description={item.subtitle} icon={item.icon} onSwitch={(checked) => onToggle(item.id, checked)} title={item.title} />
        {/each}
    </stacklayout>
</gesturerootview>
