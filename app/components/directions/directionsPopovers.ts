// The popovers the route planner opens: the profile settings, the slider of an option chip, the route options and the search of a point.
// What they show is built here, what a choice does is the callbacks of the panel.
import { HorizontalPosition, VerticalPosition } from '@nativescript-community/ui-popover';
import { showPopover } from '@nativescript-community/ui-popover/svelte';
import { type View, Utils } from '@nativescript/core';
import type { GeoLocation } from '~/handlers/GeoHandler';
import { lc } from '~/helpers/locale';
import { showSliderPopover, showToolTip } from '~/utils/ui';
import { valhallaSettingIcon } from '~/utils/routing';
import type { ValhallaProfile } from '~/utils/routing';
import { ACTIVITIES, PROFILE_CHOICES, profileLabel } from './profileOptions';
import { formatSettingValue, settingCaptions, settingScale } from './profileSettings';

export async function showProfileSettingsPopover({
    activity,
    anchor,
    getValues,
    onActivity,
    onResetAll,
    profileId,
    setValue
}: {
    /** the type of activity picked for the profile */
    activity: string;
    anchor: View;
    getValues: (key: string) => { value: number | boolean; defaultValue: number | boolean };
    onActivity: (value: string) => void;
    onResetAll: () => void;
    profileId: ValhallaProfile;
    setValue: (key: string, value: number | boolean | null) => void;
}) {
    const SettingsPopover = (await import('~/components/directions/DirectionsSettingsPopover.svelte')).default;
    await showPopover({
        view: SettingsPopover,
        anchor,
        vertPos: VerticalPosition.BELOW,
        props: {
            profile: profileId,
            title: profileLabel(profileId),
            icon: PROFILE_CHOICES.find((choice) => choice.value === profileId).icon,
            activities: ACTIVITIES[profileId]?.map((activityChoice) => ({ ...activityChoice, title: lc(`ps_activity_${activityChoice.value}`) })) ?? null,
            activity,
            onActivity,
            getValues,
            setValue,
            onResetAll,
            onInfo: (key: string) => showToolTip(lc(key))
        }
    });
}

export async function showSettingSliderPopover({
    anchor,
    defaultValue,
    key,
    onChange,
    value
}: {
    anchor: View;
    defaultValue: unknown;
    key: string;
    onChange: (value: number) => void;
    value: unknown;
}) {
    // the same slider as the profile settings: the right end is the more wanted one, a factor or a penalty is drawn reversed
    const scale = settingScale(key);
    const { min, max } = scale;
    const flip = (current: number) => (scale.reversed ? Math.round((min + max - current) * 1e6) / 1e6 : current);
    const captions = settingCaptions(key);
    const caption = (end: string) => (captions.literal ? end : lc(`ps_${end}`));
    await showSliderPopover({
        debounceDuration: 0,
        anchor,
        vertPos: VerticalPosition.BELOW,
        min,
        max,
        step: scale.step,
        value: flip(Number(value)),
        defaultValue: flip(Number(defaultValue)),
        formatter: (end) => caption(end === min ? captions.left : captions.right),
        valueFormatter: (current) => formatSettingValue(key, flip(current)),
        onChange(sliderValue) {
            onChange(flip(sliderValue));
        },
        title: lc(`ps_title_${key}`),
        icon: valhallaSettingIcon[key]
    });
}

export async function showRouteOptionsPopover({
    anchor,
    onToggle,
    switches
}: {
    anchor: View;
    onToggle: (id: string, value: boolean) => void;
    switches: { id: string; title: string; subtitle: string; value: boolean }[];
}) {
    const SwitchMenu = (await import('~/components/ui/SwitchMenu.svelte')).default;
    await showPopover({
        view: SwitchMenu,
        anchor,
        horizPos: HorizontalPosition.ALIGN_RIGHT,
        vertPos: VerticalPosition.BELOW,
        props: {
            title: lc('route_options'),
            icon: 'ph-sliders-horizontal',
            switches,
            onToggle
        }
    });
}

// stations, stops and cities first: these are what a journey starts and ends at
export async function pickJourneyPlace(anchorView: View, getCameraPosition: () => GeoLocation): Promise<any> {
    const SearchModal = (await import('~/components/search/SearchModal.svelte')).default;
    const position = getCameraPosition();
    return showPopover({
        vertPos: VerticalPosition.ALIGN_TOP,
        horizPos: HorizontalPosition.ALIGN_LEFT,
        view: SearchModal,
        anchor: anchorView,
        props: {
            width: Utils.layout.toDeviceIndependentPixels(anchorView.getMeasuredWidth()),
            position,
            rankMode: 'journey'
        }
    });
}
