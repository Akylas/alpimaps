<script lang="ts">
    // A few modes picked by an icon (travel mode: walk, bike, car...): the chosen one opens to show its name. A capsule of the
    // system glass on iOS 26 whose chosen choice is a lit glass of its own (the glass animates from one to the next), a
    // connected button group on Android (Material 3 Expressive). A value and a callback, no store.
    import { isGlass } from '~/helpers/theme';
    import { colors, fonts } from '~/variables';
    import { classes } from './classes';
    import Surface from './Surface.svelte';

    export let options: { value: string | number; icon: string; title: string }[];
    export let value: string | number;
    export let onChange: (value: string | number) => void = null;
    let className: string = null;
    export { className as class };

    // the lit glass of the chosen choice: the tint of the primary colour at 15 % (a Color takes #AARRGGBB)
    $: litGlass = { variant: 'regular', interactive: true, tint: '#26' + ($colors.colorPrimary ?? '#2457F5').replace('#', '').slice(-6) };
    const noGlass = { variant: 'none' };
</script>

<Surface class={classes('ui-choicebar', className)} kind="floating" shape="capsule" {...$$restProps}>
    <!-- the chosen one is wider: it holds its name -->
    <gridlayout columns={options.map((option) => (option.value === value ? '2.6*' : '*')).join(',')}>
        {#each options as option, index}
            <!-- not keyed: in a recycled list template the choices are updated in place; the same spans always -->
            <gridlayout
                class={classes('ui-choice', index === 0 && 'first', index === options.length - 1 && 'last', option.value === value && 'selected', isGlass && 'glass')}
                col={index}
                {...isGlass ? { iosGlassEffect: option.value === value ? litGlass : noGlass } : {}}
                on:tap={() => option.value !== value && onChange?.(option.value)}>
                <label class="ui-choice-label" horizontalAlignment="center" lineBreak="end" maxLines={1} verticalAlignment="middle">
                    <span fontFamily={$fonts.ph} text={option.icon} />
                    <span text={option.value === value ? '  ' + option.title : ''} />
                </label>
            </gridlayout>
        {/each}
    </gridlayout>
</Surface>
