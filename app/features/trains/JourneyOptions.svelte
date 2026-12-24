<script lang="ts">
    import { pickDateTime } from '@nativescript-community/ui-datetimepicker';
    import { showError } from '@shared/utils/showError';
    import dayjs from 'dayjs';
    import { lc } from '~/helpers/locale';
    import { journeyArriveBy, journeyTime } from '~/features/trains/itinerary';
    import Chip from '~/components/ui/Chip.svelte';
    import OptionChip from '~/components/ui/OptionChip.svelte';

    /** the chips of the results sheet, under its title: plain filter chips instead of the directions panel's option chips */
    export let sheet = false;

    async function pickDepartureTime() {
        try {
            const picked = await pickDateTime({ date: $journeyTime ?? new Date(), title: lc($journeyArriveBy ? 'arrive_by' : 'depart_at'), is24Hour: true });
            if (picked) {
                $journeyTime = picked;
            }
        } catch (error) {
            showError(error);
        }
    }
    $: timeLabel = $journeyTime ? dayjs($journeyTime).format('ddd D MMM HH:mm') : lc('now');
    $: modeLabel = lc($journeyArriveBy ? 'arrive_by' : 'depart_at');
    $: modeIcon = $journeyArriveBy ? 'ph-clock-clockwise' : 'ph-clock-countdown';
</script>

{#if sheet}
    <Chip icon="ph-clock" label={timeLabel} onLongPress={() => ($journeyTime = null)} onTap={pickDepartureTime} />
    <Chip icon={modeIcon} label={modeLabel} onTap={() => ($journeyArriveBy = !$journeyArriveBy)} />
{:else}
    <OptionChip icon="ph-clock" label={timeLabel} onLongPress={() => ($journeyTime = null)} onTap={pickDepartureTime} />
    <OptionChip icon={modeIcon} label={modeLabel} onTap={() => ($journeyArriveBy = !$journeyArriveBy)} />
{/if}
