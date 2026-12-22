import { VerticalPosition } from '@nativescript-community/ui-popover';
import { ApplicationSettings, View } from '@nativescript/core';
import { debounce } from '@nativescript/core/utils';
import { showError } from '@shared/utils/showError';
import { Writable, get } from 'svelte/store';
import { lc } from '~/helpers/locale';
import { elevationProfileFilterStep, elevationProfileSmoothWindow } from '~/routeFeatures/profile/settings';
import { chartShowWaypoints, showAscents, showGradeColors } from '~/stores/mapStore';
import {
    DEFAULT_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE,
    DEFAULT_ELEVATION_PROFILE_ASCENTS_MIN_GAIN,
    DEFAULT_ELEVATION_PROFILE_FILTER_STEP,
    DEFAULT_ELEVATION_PROFILE_GRADE_BASELINE,
    DEFAULT_ELEVATION_PROFILE_GRADE_MIN_SECTION,
    DEFAULT_ELEVATION_PROFILE_SMOOTH_WINDOW,
    SETTINGS_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE,
    SETTINGS_ELEVATION_PROFILE_ASCENTS_MIN_GAIN,
    SETTINGS_ELEVATION_PROFILE_GRADE_BASELINE,
    SETTINGS_ELEVATION_PROFILE_GRADE_MIN_SECTION
} from '~/utils/constants';
import { showPopoverMenu } from '~/utils/ui/index.common';
import { screenWidthDips } from '~/variables';

/** The popover of the elevation profile's settings, over the button that was long pressed. */
export async function showElevationProfileSettings(event: { object: View }) {
    try {
        await showPopoverMenu({
            // debounceDuration: 0,
            anchor: event.object,
            vertPos: VerticalPosition.ABOVE,
            props: {
                width: screenWidthDips * 0.8,
                autoSizeListItem: true,
                onCheckBox: (item, value, event) => {
                    if (item.store) {
                        (item.store as Writable<boolean>).set(value);
                    } else {
                        ApplicationSettings.setBoolean(item.key || item.id, value);
                    }
                }
            },
            options: [
                {
                    type: 'switch',
                    store: showGradeColors,
                    value: get(showGradeColors),
                    title: lc('show_elevation_profile_grade_colors')
                },
                {
                    type: 'switch',
                    store: showAscents,
                    value: get(showAscents),
                    title: lc('show_elevation_profile_ascents')
                },
                {
                    type: 'switch',
                    store: chartShowWaypoints,
                    value: get(chartShowWaypoints),
                    title: lc('chart_show_waypoints')
                },
                {
                    type: 'slider',
                    title: lc('elevation_profile_smooth_window'),
                    icon: 'mdi-window-closed-variant',
                    min: 0,
                    max: 50,
                    defaultValue: DEFAULT_ELEVATION_PROFILE_SMOOTH_WINDOW,
                    step: 1,
                    value: get(elevationProfileSmoothWindow),
                    onChange: debounce((item, value) => {
                        elevationProfileSmoothWindow.set(value);
                    }, 10)
                },
                {
                    type: 'slider',
                    title: lc('elevation_profile_filter_step'),
                    icon: 'mdi-filter',
                    min: 0,
                    max: 50,
                    defaultValue: DEFAULT_ELEVATION_PROFILE_FILTER_STEP,
                    step: 1,
                    value: get(elevationProfileFilterStep),
                    onChange: debounce((item, value) => {
                        elevationProfileFilterStep.set(value);
                    }, 10)
                },
                {
                    // the knob that decides how sharp the grades read: below the DEM resolution
                    // the profile only differentiates terrain noise
                    type: 'slider',
                    title: lc('elevation_profile_grade_baseline'),
                    icon: 'mdi-slope-uphill',
                    min: 20,
                    max: 400,
                    defaultValue: DEFAULT_ELEVATION_PROFILE_GRADE_BASELINE,
                    step: 10,
                    value: ApplicationSettings.getNumber(SETTINGS_ELEVATION_PROFILE_GRADE_BASELINE, DEFAULT_ELEVATION_PROFILE_GRADE_BASELINE),
                    onChange: debounce((item, value) => {
                        ApplicationSettings.setNumber(SETTINGS_ELEVATION_PROFILE_GRADE_BASELINE, value);
                    }, 10)
                },
                {
                    type: 'slider',
                    title: lc('elevation_profile_grade_min_section'),
                    icon: 'mdi-arrow-expand-horizontal',
                    min: 20,
                    max: 1000,
                    defaultValue: DEFAULT_ELEVATION_PROFILE_GRADE_MIN_SECTION,
                    step: 10,
                    value: ApplicationSettings.getNumber(SETTINGS_ELEVATION_PROFILE_GRADE_MIN_SECTION, DEFAULT_ELEVATION_PROFILE_GRADE_MIN_SECTION),
                    onChange: debounce((item, value) => {
                        ApplicationSettings.setNumber(SETTINGS_ELEVATION_PROFILE_GRADE_MIN_SECTION, value);
                    }, 10)
                },
                {
                    type: 'slider',
                    title: lc('elevation_profile_ascents_min_gain'),
                    icon: 'mdi-trending-up',
                    min: 0,
                    step: 20,
                    max: 1000,
                    defaultValue: DEFAULT_ELEVATION_PROFILE_ASCENTS_MIN_GAIN,
                    value: ApplicationSettings.getNumber(SETTINGS_ELEVATION_PROFILE_ASCENTS_MIN_GAIN, DEFAULT_ELEVATION_PROFILE_ASCENTS_MIN_GAIN),
                    onChange: debounce((item, value) => {
                        ApplicationSettings.setNumber(SETTINGS_ELEVATION_PROFILE_ASCENTS_MIN_GAIN, value);
                    }, 10)
                },
                {
                    type: 'slider',
                    title: lc('elevation_profile_ascents_dip_tolerance'),
                    icon: 'mdi-transfer-down',
                    min: 0,
                    max: 1000,
                    defaultValue: DEFAULT_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE,
                    step: 20,
                    value: ApplicationSettings.getNumber(SETTINGS_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE, DEFAULT_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE),
                    onChange: debounce((item, value) => {
                        ApplicationSettings.setNumber(SETTINGS_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE, value);
                    }, 10)
                }
            ]
        });
    } catch (error) {
        showError(error);
    }
}
