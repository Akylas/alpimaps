<script lang="ts">
    // The search field of a page or a sheet: a plain filled bar with a magnifier and a clear button. The text goes to `onChange`.
    import { fonts } from '~/variables';
    import { classes } from './classes';

    export let hint: string;
    export let onChange: (text: string) => void = null;
    let className: string = null;
    export { className as class };

    let text = '';
    function change(value: string) {
        text = value ?? '';
        onChange?.(text);
    }
</script>

<gridlayout class={classes('ui-searchfield', className)} columns="auto,*,auto" {...$$restProps}>
    <label class="ui-searchfield-icon" fontFamily={$fonts.ph} text="ph-magnifying-glass" />
    <textfield
        class="ui-searchfield-text"
        autocapitalizationType="none"
        autocorrect={false}
        col={1}
        floating={false}
        {hint}
        placeholder={hint}
        returnKeyType="search"
        {text}
        variant="none"
        verticalTextAlignment="center"
        on:textChange={(event) => change(event['value'])}
    />
    <label class="ui-searchfield-icon" col={2} fontFamily={$fonts.ph} text="ph-x" visibility={text.length ? 'visible' : 'collapse'} on:tap={() => change('')} />
</gridlayout>
