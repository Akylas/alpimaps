<script lang="ts">
    // The page of the design: the system bar (an `<appBar>` child) over the content, nothing drawn by the app.
    export let id: string = null;
</script>

<appPage {id}>
    <slot />
</appPage>
