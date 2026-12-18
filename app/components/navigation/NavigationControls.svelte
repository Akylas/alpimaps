<script lang="ts">
    import { lc } from '@nativescript-community/l';
    import { confirm } from '@nativescript-community/ui-dialogs';
    import { showError } from '@shared/utils/showError';
    import { confirmStopNavigation } from '~/components/navigation/stopNavigation';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import { SessionState, recordingState } from '~/handlers/GeoHandler';
    import { pauseRecording, resumeRecording, stopRecording } from '~/routeFeatures/ride/recorder';
    import { navigationService } from '~/services/NavigationService';
    import { isNavigationRunning, navigationScale } from '~/stores/navigationStore';
    import { NAVPRIMARY_SIZE } from '~/utils/navigation';
    import { colors, fonts } from '~/variables';

    $: ({ colorError } = $colors);

    /** the controls of a ride recorded from the position, not of a navigation: the same button, and a stop beside it */
    export let recording = false;
    $: running = recording ? $recordingState === SessionState.RUNNING : $isNavigationRunning;

    $: buttonSize = Math.round(NAVPRIMARY_SIZE * $navigationScale);

    async function togglePause() {
        try {
            if (recording) {
                await (running ? pauseRecording() : resumeRecording());
                return;
            }
            await navigationService.toggle();
        } catch (error) {
            showError(error);
        }
    }
    // stopping saves the ride, but a stop by accident still ends the recording
    async function endRecording() {
        try {
            const result = await confirm({ title: lc('stop_recording'), okButtonText: lc('stop_recording'), cancelButtonText: lc('cancel') });
            if (result) {
                stopRecording();
            }
        } catch (error) {
            showError(error);
        }
    }
</script>

<!-- the primary action, alone in its corner: what it does changes with the state, never where it is -->
<stacklayout orientation="horizontal" verticalAlignment="center" {...$$restProps}>
    {#if recording}
        <RoundButton accessibilityLabel={lc('stop_recording')} color={colorError} height={buttonSize} icon="ph-stop-circle" marginRight={8} onTap={endRecording} size="bar" tonal={true} width={buttonSize} />
    {/if}
    <!-- iOS 26: the system's tinted glass button, so the long press is its own -->
    <RoundButton
        accessibilityLabel={running ? lc('pause') : lc('resume')}
        class="nav-primary"
        height={buttonSize}
        icon={running ? 'phf-pause' : 'phf-play'}
        iconFontFamily={$fonts.phf}
        onLongPress={recording ? undefined : confirmStopNavigation}
        onTap={togglePause}
        prominent={true}
        size="bar"
        width={buttonSize} />
</stacklayout>
