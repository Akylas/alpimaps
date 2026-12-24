<script lang="ts">
    // An action of an `<AppBar>`: in the bar on Android, at the right on iOS.
    export let icon: string;
    export let onTap: (event) => void;
</script>

<appBarItem android.position="actionBar" {icon} ios.position="right" {...$$restProps} on:tap={(event) => onTap(event)} />
