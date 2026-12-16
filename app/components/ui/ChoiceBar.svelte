<script lang="ts">
    // A few modes picked by an icon (travel mode: walk, bike, car...). iOS 26: the system tab bar itself (a capsule of glass,
    // its lens slides to the chosen mode and follows a drag), through `ui-bottomnavigationbar`. Elsewhere (Android: a connected
    // button group of Material 3 Expressive): the chosen one opens to show its name next to its icon.
    // A value and a callback, no store. An option has the glyph `icon` and, for the system bar, the native `image` (`res://ph_…`).
    import { isGlass } from '~/helpers/theme';
    import { fonts } from '~/variables';
    import { classes } from './classes';
    import Surface from './Surface.svelte';

    export let options: { value: string | number; icon: string; image?: string; title: string }[];
    export let value: string | number;
    export let onChange: (value: string | number) => void = null;
    let className: string = null;
    export { className as class };

    $: selectedIndex = Math.max(
        0,
        options.findIndex((option) => option.value === value)
    );

    function handleSelected(event: { newIndex: number }) {
        const option = options[event.newIndex];
        if (option && option.value !== value) {
            onChange?.(option.value);
        }
    }
</script>

{#if isGlass}
    <bottomnavigationbar class={classes('ui-choicebar-system', className)} selectedTabIndex={selectedIndex} titleVisibility="always" {...$$restProps} on:tabSelected={handleSelected}>
        {#each options as option (option.value)}
            <bottomnavigationtab icon={option.image} title={option.title} />
        {/each}
    </bottomnavigationbar>
{:else}
    <Surface class={classes('ui-choicebar', className)} kind="floating" shape="capsule" {...$$restProps}>
        <!-- the chosen one is wider: it holds its name -->
        <gridlayout columns={options.map((option) => (option.value === value ? '2.6*' : '*')).join(',')}>
            {#each options as option, index}
                <gridlayout class={classes('ui-choice', index === 0 && 'first', index === options.length - 1 && 'last', option.value === value && 'selected')} col={index} on:tap={() => option.value !== value && onChange?.(option.value)}>
                    <label class="ui-choice-label" horizontalAlignment="center" lineBreak="end" maxLines={1} verticalAlignment="middle">
                        <span fontFamily={$fonts.ph} fontSize={20} text={option.icon} />
                        <span fontSize={15} text={option.value === value ? '  ' + option.title : ''} />
                    </label>
                </gridlayout>
            {/each}
        </gridlayout>
    </Surface>
{/if}
