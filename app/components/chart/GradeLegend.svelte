<script lang="ts">
    // the chart's grade colours with their thresholds, steepest descent to steepest climb
    import { Color } from '@nativescript/core';
    import { lc } from '~/helpers/locale';
    import { isEInk } from '~/helpers/theme';
    import { lensInGreys } from '~/stores/mapStore';
    import { gradeBuckets, gradeShades } from '~/utils/grade';
    import { colors } from '~/variables';

    /** the steepest grade of the route, %: said at the end of the row. None when it has no climb */
    export let maxGrade = 0;

    let { colorOnSurface, colorOnSurfaceVariant } = $colors;
    $: ({ colorOnSurface, colorOnSurfaceVariant } = $colors);

    const greys = lensInGreys();
    const columns = gradeBuckets.map(() => '*').join(',');
</script>

<gridlayout columns="*,auto" padding="0 8 2 8" {...$$restProps}>
    <gridlayout {columns} rows={isEInk ? '8,auto' : '6,auto'}>
        {#each gradeBuckets as bucket, index}
            <!-- the shade it is under the chart on e-ink, where its colour is a grey like the others; a hairline keeps the clear one in view -->
            <absolutelayout backgroundColor={greys ? new Color('#000000').setAlpha(gradeShades[index]).hex : bucket.color} borderColor={colorOnSurface} borderWidth={isEInk ? 0.5 : 0} col={index} />
            {#if index > 0}
                <label col={index} color={colorOnSurfaceVariant} fontSize={10} marginLeft={-8} row={1} text={bucket.from + ''} textAlignment="center" width={16} />
            {/if}
        {/each}
        <label col={gradeBuckets.length - 1} color={colorOnSurfaceVariant} fontSize={10} horizontalAlignment="right" row={1} text="%" />
    </gridlayout>
    {#if maxGrade > 0}
        <label col={1} color={colorOnSurface} fontSize={11} fontWeight="bold" marginLeft={12} text={lc('profile_max_grade', Math.round(maxGrade))} verticalAlignment="center" />
    {/if}
</gridlayout>
