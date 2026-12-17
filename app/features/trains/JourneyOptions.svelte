<script lang="ts">
    import { pickDateTime } from '@nativescript-community/ui-datetimepicker';
    import { showError } from '@shared/utils/showError';
    import dayjs from 'dayjs';
    import { lc } from '~/helpers/locale';
    import { journeyArriveBy, journeyTime } from '~/features/trains/itinerary';
    import OptionChip from '~/components/ui/OptionChip.svelte';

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
</script>

<OptionChip icon="ph-clock" label={$journeyTime ? dayjs($journeyTime).format('ddd D MMM HH:mm') : lc('now')} onLongPress={() => ($journeyTime = null)} onTap={pickDepartureTime} />
<OptionChip icon={$journeyArriveBy ? 'ph-clock-clockwise' : 'ph-clock-countdown'} label={lc($journeyArriveBy ? 'arrive_by' : 'depart_at')} onTap={() => ($journeyArriveBy = !$journeyArriveBy)} />
