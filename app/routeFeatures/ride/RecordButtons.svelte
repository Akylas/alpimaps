<script lang="ts">
    // starts recording the position into a ride, without a route. Once it records, the recording bar has the controls
    import { showError } from '@shared/utils/showError';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import { MAP_GAP } from '~/components/ui/metrics';
    import { isEInk } from '~/helpers/theme';
    import { colors, fonts } from '~/variables';
    import { recordingState } from '~/handlers/GeoHandler';
    import { lc } from '~/helpers/locale';
    import { startRecording } from '~/routeFeatures/ride/recorder';

    export let shown = true;

    async function start() {
        try {
            await startRecording();
        } catch (error) {
            showError(error);
        }
    }
</script>

<stacklayout {...$$restProps} visibility={shown && $recordingState === null ? 'visible' : 'collapse'}>
    <!-- the red dot; e-ink has only black -->
    <RoundButton
        accessibilityLabel={lc('start_recording')}
        color={isEInk ? null : $colors.colorError}
        floating={true}
        horizontalAlignment="center"
        icon="phf-record"
        iconFontFamily={$fonts.phf}
        margin={`0 ${MAP_GAP} ${MAP_GAP} ${MAP_GAP}`}
        size="bar"
        onTap={start}
    />
</stacklayout>
