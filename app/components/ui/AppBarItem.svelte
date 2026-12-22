<script lang="ts">
    // An action of an `<AppBar>`: in the bar on Android, at the right on iOS.
    export let icon: string;
    /** what a screen reader says (the item's text, which an icon hides) */
    export let label: string = null;
    export let onTap: (event) => void;
</script>

<appBarItem android.position="actionBar" {icon} ios.position="right" {...label ? { text: label } : {}} {...$$restProps} on:tap={(event) => onTap(event)} />
