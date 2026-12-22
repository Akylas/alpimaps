<script lang="ts">
    // Android draws the wavy Material 3 Expressive indicator, iOS a 4 bar. Looks are in `.ui-progress`.
    export let value = 0;
    export let max = 100;
    export let indeterminate = false;
    export let wavy = true;
</script>

<progress class="ui-progress" {indeterminate} maxValue={max} {value} {wavy} {...$$restProps} />
