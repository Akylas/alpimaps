<script lang="ts">
    // The track of a followed train, the biggest thing of its card: the word over the value. No value yet: a dashed tile with a dash, never an empty one.
    // `filled`: the track changed, the old one `was` stays beside it, struck through.
    import { classes } from '~/components/ui/classes';

    export let caption: string;
    export let value: string | undefined = undefined;
    export let width: number | 'auto' = 84;
    export let height = 92;
    export let filled = false;
    export let dim = false;
    export let was: string = null;
</script>

<gridlayout class={classes('followed-tile', !value && 'dashed', filled && 'filled', dim && 'dim')} {height} rows="auto,*" {width} {...$$restProps}>
    <label class="followed-tile-caption" text={caption.toUpperCase()} />
    <stacklayout horizontalAlignment="center" orientation="horizontal" row={1} verticalAlignment="middle">
        <label class="followed-tile-value" fontSize={Math.round(height * 0.46)} text={value || '–'} />
        <label class="followed-tile-was" marginLeft={3} text={was ?? ''} verticalAlignment="bottom" visibility={filled && was ? 'visible' : 'collapse'} />
    </stacklayout>
</gridlayout>
