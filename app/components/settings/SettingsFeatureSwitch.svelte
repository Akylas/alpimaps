<script lang="ts">
    import SettingsRow from '~/components/settings/SettingsRow.svelte';
    import { showSettings } from '~/utils/ui';
    import { colors } from '~/variables';

    export let item;

    // the checkbox of a feature's row; the row itself opens the feature's page
    function onFeatureSwitch(value: boolean) {
        if (item.value !== value) {
            item.value = value;
            item.store.set(value);
        }
    }
</script>

<SettingsRow chevron="ph-caret-right" {item} on:tap={() => showSettings({ title: item.title, id: `settings[${item.page}]`, subSettingsOptions: item.page })}>
    <stacklayout orientation="horizontal" verticalAlignment="center">
        <switch accessibilityLabel={item.title} checked={item.value} verticalAlignment="center" on:checkedChange={(event) => onFeatureSwitch(event.value)} />
        <absolutelayout backgroundColor={$colors.colorOutlineVariant} height={26} marginLeft={12} marginRight={4} verticalAlignment="center" width={1} />
    </stacklayout>
</SettingsRow>
