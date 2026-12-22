<script lang="ts">
    // A block of a page: a label over one group of rows (UX rule 17). The rows are the default slot.
    export let title: string = null;
</script>

<stacklayout {...$$restProps}>
    <label class="ui-section-label" text={title ?? ''} visibility={title ? 'visible' : 'collapse'} />
    <stacklayout class="ui-group">
        <slot />
    </stacklayout>
</stacklayout>
