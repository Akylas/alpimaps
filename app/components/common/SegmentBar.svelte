<script lang="ts">
    // a segmented control: equal columns that never wrap or overflow, the selected one filled. Four segments at most, all
    // there, the unused ones collapsed: a list template keeps the same views from one item to the next
    import type { Writable } from 'svelte/store';
    import { isEInk } from '~/helpers/theme';
    import { colors, fonts } from '~/variables';

    export let options: { value: string | number; title: string; icon?: string }[];
    export let store: Writable<string | number>;

    let { colorOnPrimaryContainer, colorOnSurface, colorOutline, colorPrimaryContainer } = $colors;
    $: ({ colorOnPrimaryContainer, colorOnSurface, colorOutline, colorPrimaryContainer } = $colors);

    $: segments = [0, 1, 2, 3].map((index) => {
        const option = options[index];
        const selected = !!option && option.value === $store;
        return {
            option,
            backgroundColor: selected ? (isEInk ? 'black' : colorPrimaryContainer) : 'transparent',
            color: selected ? (isEInk ? 'white' : colorOnPrimaryContainer) : colorOnSurface,
            fontWeight: selected ? 'bold' : 'normal'
        };
    });
</script>

<gridlayout borderColor={isEInk ? colorOnSurface : colorOutline} borderRadius={12} borderWidth={1} columns={options.map(() => '*').join(',')} height={38} padding="2" {...$$restProps}>
    <label
        backgroundColor={segments[0].backgroundColor}
        borderRadius={9}
        col={0}
        color={segments[0].color}
        lineBreak="end"
        maxLines={1}
        textAlignment="center"
        verticalTextAlignment="center"
        visibility={segments[0].option ? 'visible' : 'collapse'}
        on:tap={() => store.set(options[0].value)}>
        <span fontFamily={$fonts.mdi} fontSize={16} text={segments[0].option?.icon ? segments[0].option.icon + ' ' : ''} />
        <span fontSize={13} fontWeight={segments[0].fontWeight} text={segments[0].option?.title ?? ''} />
    </label>
    <label
        backgroundColor={segments[1].backgroundColor}
        borderRadius={9}
        col={1}
        color={segments[1].color}
        lineBreak="end"
        maxLines={1}
        textAlignment="center"
        verticalTextAlignment="center"
        visibility={segments[1].option ? 'visible' : 'collapse'}
        on:tap={() => store.set(options[1].value)}>
        <span fontFamily={$fonts.mdi} fontSize={16} text={segments[1].option?.icon ? segments[1].option.icon + ' ' : ''} />
        <span fontSize={13} fontWeight={segments[1].fontWeight} text={segments[1].option?.title ?? ''} />
    </label>
    <label
        backgroundColor={segments[2].backgroundColor}
        borderRadius={9}
        col={2}
        color={segments[2].color}
        lineBreak="end"
        maxLines={1}
        textAlignment="center"
        verticalTextAlignment="center"
        visibility={segments[2].option ? 'visible' : 'collapse'}
        on:tap={() => store.set(options[2].value)}>
        <span fontFamily={$fonts.mdi} fontSize={16} text={segments[2].option?.icon ? segments[2].option.icon + ' ' : ''} />
        <span fontSize={13} fontWeight={segments[2].fontWeight} text={segments[2].option?.title ?? ''} />
    </label>
    <label
        backgroundColor={segments[3].backgroundColor}
        borderRadius={9}
        col={3}
        color={segments[3].color}
        lineBreak="end"
        maxLines={1}
        textAlignment="center"
        verticalTextAlignment="center"
        visibility={segments[3].option ? 'visible' : 'collapse'}
        on:tap={() => store.set(options[3].value)}>
        <span fontFamily={$fonts.mdi} fontSize={16} text={segments[3].option?.icon ? segments[3].option.icon + ' ' : ''} />
        <span fontSize={13} fontWeight={segments[3].fontWeight} text={segments[3].option?.title ?? ''} />
    </label>
</gridlayout>
