<script lang="ts">
    // A choice among a few short values: a segmented control in a group of its own, under its section label (UX rule 18).
    import { type RowPosition, classes } from '~/components/ui/classes';
    import Segmented from '~/components/ui/Segmented.svelte';

    interface SegmentItem {
        options: { value: string; title: string }[];
        currentValue: () => string;
        onSelect: (value: string) => void;
        position?: RowPosition;
    }

    export let item: SegmentItem;

    let value = item.currentValue();
    $: value = item.currentValue();

    function handleChange(next: string | number) {
        value = String(next);
        item.onSelect(value);
    }
</script>

<gridlayout class={classes('ui-row', 'carded', item.position)}>
    <Segmented onChange={handleChange} options={item.options} {value} />
</gridlayout>
