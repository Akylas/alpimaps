<script lang="ts">
    // A place of the results as a card (UX of the results pager): its icon tile, name, address and distance, whether it is open and
    // what it offers, then Save and the buttons to reach it. A card of the pager: `FloatingCard` is its shell.
    import { lc } from '~/helpers/locale';
    import { convertElevation, formatDistance, getAddress } from '~/helpers/formatter';
    import { fonts } from '~/variables';
    import Button from '~/components/ui/Button.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import OpenStateChip from '../items/OpenStateChip.svelte';
    import { PLACE_CARD_ACTIONS, type PlaceAction, type ResultItem, placeActions, placeDetails } from './placeCardContent';
    import { itemGlyph } from './resultPins';

    export let item: ResultItem;
    export let onSave: () => void = null;
    export let onAction: (action: PlaceAction) => void = null;
    export let onActionHint: (title: string) => void = null;

    $: properties = item.properties ?? {};
    $: ({ icon, fontFamily } = itemGlyph(item));
    $: address = properties.address ? getAddress(item).join(' ') : (item.subtitle ?? '');
    $: details = placeDetails(properties, convertElevation);
    $: actions = placeActions(properties).slice(0, PLACE_CARD_ACTIONS);
</script>

<gridlayout clipToBounds={false} rows="auto,*,auto">
    <gridlayout columns="auto,*,auto">
        <label class="result-tile" {fontFamily} text={icon ?? ''} />
        <stacklayout class="result-heading" col={1} verticalAlignment="middle">
            <label class="result-title" lineBreak="end" maxLines={1} text={item.title} />
            <label class="result-subtitle" lineBreak="end" maxLines={1} text={address} visibility={address ? 'visible' : 'collapse'} />
        </stacklayout>
        <label class="result-distance" col={2} text={item.distance ? formatDistance(item.distance) : ''} />
    </gridlayout>

    <gridlayout columns="auto,*" row={1} verticalAlignment="middle">
        <OpenStateChip checkable={false} {item} />
        <stacklayout col={1} horizontalAlignment="right" orientation="horizontal" verticalAlignment="middle">
            {#each details as detail}
                <label class="result-detail-icon" fontFamily={$fonts.ph} text={detail.icon} />
                <label class="result-detail-text" lineBreak="end" maxLines={1} text={detail.text ?? ''} visibility={detail.text ? 'visible' : 'collapse'} />
            {/each}
        </stacklayout>
    </gridlayout>

    <!-- the system buttons lift when touched, outside their own bounds: none of their parents clips -->
    <gridlayout clipToBounds={false} columns="auto,*" row={2}>
        <Button icon="ph-bookmark-simple" label={lc('save')} onTap={() => onSave?.()} />
        <stacklayout clipToBounds={false} col={1} horizontalAlignment="right" orientation="horizontal">
            {#each actions as action (action.id + (action.value ?? ''))}
                <RoundButton
                    class="result-action"
                    accessibilityLabel={lc(action.titleKey)}
                    icon={action.icon}
                    onLongPress={() => onActionHint?.(lc(action.titleKey))}
                    onTap={() => onAction?.(action)}
                    size="bar"
                    tonal={true}
                />
            {/each}
        </stacklayout>
    </gridlayout>
</gridlayout>
