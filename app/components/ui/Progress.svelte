<script lang="ts">
    // Android draws the wavy Material 3 Expressive indicator, iOS a 4 bar. Looks are in `.ui-progress`.
    export let value = 0;
    export let max = 100;
    export let indeterminate = false;
    export let wavy = __ANDROID__;
</script>

<!-- `wavy` is the ui-progress plugin's: svelte-native's typings do not know it -->
<progress class="ui-progress" {indeterminate} maxValue={max} {value} {...{ wavy }} {...$$restProps} />
