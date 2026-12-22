<script lang="ts">
    // The hint to move the phone in a figure of eight when the heading is not reliable, in the design's danger outline.
    import { lc } from '~/helpers/locale';
    import { colors, fonts } from '~/variables';
</script>

<label
    borderColor={$colors.colorError}
    borderRadius={14}
    borderWidth={1}
    color={$colors.colorError}
    fontSize={12}
    horizontalAlignment="center"
    margin="0 16 8 16"
    padding="6 12"
    textWrap={true}
    {...$$restProps}
>
    <cspan fontFamily={$fonts.ph} fontSize={14} text="ph-arrows-clockwise " />
    <cspan text={lc('calibration_needed')} />
</label>
