import { ApplicationSettings, Device } from '@nativescript/core';
import { getLocaleDisplayName, lc } from '~/helpers/locale';
import { packageService } from '~/services/PackageService';
import { isHibreakAvailable } from '~/utils/screen';

/** the a9 watch needs its screen woken for the gps to keep reporting */
const isA9Watch = __ANDROID__ && Device.model === 'HLTE556N';

/** the rows of the root page: its sub pages are built by `getSubSettings` when opened */
export function getRootSettings(getSubSettings: (id: string) => any[]): any[] {
    return (
        [
            {
                type: 'header',
                title: lc('donate')
            },
            {
                type: 'sectionheader',
                title: lc('general')
            },
            {
                id: 'language',
                asValue: true,
                icon: 'ph-translate',
                description: () => getLocaleDisplayName(),
                title: lc('language')
            },
            {
                id: 'sub_settings',
                icon: 'ph-palette',
                title: lc('appearance'),
                description: lc('appearance_settings'),
                options: () => getSubSettings('appearance')
            },
            {
                id: 'sub_settings',
                icon: 'ph-ruler',
                title: lc('units'),
                description: lc('units_settings'),
                options: () => getSubSettings('units')
            },
            {
                id: 'sub_settings',
                icon: 'ph-cards',
                title: lc('behavior'),
                description: lc('behavior_settings'),
                options: () => getSubSettings('behavior')
            },
            {
                type: 'sectionheader',
                title: lc('map')
            },
            {
                id: 'map_language',
                asValue: true,
                icon: 'ph-globe-hemisphere-west',
                description: () => getLocaleDisplayName(ApplicationSettings.getString('map_language')),
                title: lc('map_language')
            },
            {
                id: 'sub_settings',
                icon: 'ph-database',
                title: lc('map_data'),
                description: lc('map_data_settings'),
                options: () => getSubSettings('map_data')
            },
            {
                id: 'sub_settings',
                icon: 'ph-cube',
                title: lc('terrain_3d'),
                description: lc('terrain_3d_settings'),
                options: () => getSubSettings('terrain_3d')
            },
            {
                id: 'sub_settings',
                icon: 'ph-mountains',
                title: lc('peak_finder'),
                description: lc('peak_finder_settings'),
                options: () => getSubSettings('peak_finder')
            },
            {
                id: 'sub_settings',
                icon: 'ph-map-pin',
                title: lc('address'),
                description: lc('address_settings'),
                options: () => getSubSettings('address')
            },
            {
                id: 'sub_settings',
                icon: 'ph-key',
                title: lc('api_keys'),
                description: lc('api_keys_settings'),
                options: () => getSubSettings('api_keys')
            },
            {
                type: 'sectionheader',
                title: lc('routing')
            },
            {
                id: 'sub_settings',
                icon: 'ph-signpost',
                title: lc('directions'),
                description: lc('directions_settings'),
                options: () => getSubSettings('directions')
            },
            {
                id: 'sub_settings',
                icon: 'ph-navigation-arrow',
                title: lc('navigation'),
                description: lc('navigation_settings'),
                options: () => getSubSettings('navigation')
            }
        ] as any[]
    )
        .concat(
            packageService.offlineRoutingSearchService
                ? [
                      {
                          id: 'sub_settings',
                          icon: 'ph-path',
                          title: lc('offline_routing'),
                          description: lc('offline_routing_settings'),
                          options: () => getSubSettings('valhalla')
                      }
                  ]
                : []
        )
        .concat([
            {
                id: 'sub_settings',
                icon: 'ph-chart-line',
                title: lc('route_analysis'),
                description: lc('route_analysis_settings'),
                options: () => getSubSettings('route_analysis')
            },
            {
                type: 'sectionheader',
                title: lc('location')
            },
            {
                id: 'sub_settings',
                icon: 'ph-crosshair',
                title: lc('geolocation'),
                description: lc('geolocation_settings'),
                options: () => getSubSettings('geolocation')
            }
        ])
        .concat(
            isA9Watch
                ? [
                      {
                          id: 'sub_settings',
                          icon: 'ph-watch',
                          title: lc('a9_settings'),
                          description: lc('a9_settings_desc'),
                          options: () => getSubSettings('a9')
                      }
                  ]
                : []
        )
        .concat(
            isHibreakAvailable()
                ? [
                      {
                          id: 'sub_settings',
                          icon: 'ph-monitor',
                          title: lc('hibreak_settings'),
                          description: lc('hibreak_settings_desc'),
                          options: () => getSubSettings('hibreak')
                      }
                  ]
                : []
        )
        .concat([
            {
                type: 'sectionheader',
                title: lc('advanced')
            }
        ])
        .concat(
            PLAY_STORE_BUILD
                ? [
                      {
                          id: 'sub_settings',
                          icon: 'ph-bug',
                          title: lc('debugging'),
                          description: lc('debugging_settings_desc'),
                          options: () => getSubSettings('debugging')
                      }
                  ]
                : []
        )
        .concat([
            {
                id: 'gestures',
                title: lc('gestures_tips'),
                description: lc('gestures_tips_desc')
            },
            {
                id: 'third_party',
                title: lc('third_parties'),
                description: lc('list_used_third_parties')
            },
            {
                id: 'feedback',
                title: lc('send_feedback')
            }
        ])
        .concat(
            PLAY_STORE_BUILD
                ? [
                      {
                          id: 'review',
                          title: lc('review_application')
                      }
                  ]
                : []
        )
        .concat([
            {
                type: 'sectionheader',
                title: lc('backup_restore')
            },
            {
                id: 'export_settings',
                title: lc('export_settings'),
                description: lc('export_settings_desc')
            },
            {
                id: 'import_settings',
                title: lc('import_settings'),
                description: lc('import_settings_desc')
            }
        ]);
}
