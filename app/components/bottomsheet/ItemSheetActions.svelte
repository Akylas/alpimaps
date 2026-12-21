<script lang="ts">
    import { actionLabel } from '~/components/bottomsheet/itemSheetLayout';
    import Button from '~/components/ui/Button.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import { fonts } from '~/variables';

    interface ActionButton {
        id: string;
        text: string;
        label?: string;
        tooltip?: string;
    }

    /** the buttons that carry their words, the filled one being `mainId` */
    export let labelled: ActionButton[];
    export let mainId: string;
    /** the round icon buttons */
    export let round: ActionButton[];
    export let onTap: (action: ActionButton, event) => unknown;
    export let onLongPress: (action: ActionButton, event) => unknown;
</script>

<gridlayout class="info-actions" {...$$restProps}>
    <stacklayout id="bottomsheetbuttons" orientation="horizontal" verticalAlignment="middle">
        {#each labelled as action (action.id)}
            <Button
                id={action.id}
                class="info-action-label"
                icon={action.text}
                iconFontFamily={$fonts.mdi}
                kind={action.id === mainId ? 'filled' : 'tonal'}
                label={actionLabel(action)}
                onLongPress={(event) => onLongPress(action, event)}
                onTap={(event) => onTap(action, event)} />
        {/each}
        {#each round as action (action.id)}
            <RoundButton
                id={action.id}
                class="info-action"
                accessibilityLabel={actionLabel(action)}
                icon={action.text}
                iconFontFamily={$fonts.mdi}
                size="bar"
                onLongPress={(event) => onLongPress(action, event)}
                onTap={(event) => onTap(action, event)} />
        {/each}
    </stacklayout>
</gridlayout>
