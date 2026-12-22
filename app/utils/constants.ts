import { Screen } from '@nativescript/core';
import type { RideRecordMode } from '~/routeFeatures/ride/mode';

export const ALERT_OPTION_MAX_HEIGHT = Screen.mainScreen.heightDIPs * 0.47;

export const SETTINGS_IMPERIAL = 'imperial';
export const SETTINGS_UNITS = 'units';
export const SETTINGS_FONTSCALE = 'fontscale';
export const SETTINGS_LANGUAGE = 'language';
export const SETTINGS_MAP_FONT_SCALE = 'map_font_scale';
export const SETTINGS_COLOR_THEME = 'color_theme';
export const SETTINGS_ENABLE_CRASH_REPORT = 'enable_crash_report';

export const DEFAULT_LOCALE = 'auto';
export const DEFAULT_COLOR_THEME = 'default';

export const MAP_FONT_SCALE = 1;

export const SETTINGS_VALHALLA_MAX_DISTANCE_PEDESTRIAN = 'service_limits.pedestrian.max_distance';
export const SETTINGS_VALHALLA_MAX_DISTANCE_BICYCLE = 'service_limits.bicycle.max_distance';
export const SETTINGS_VALHALLA_MAX_DISTANCE_AUTO = 'service_limits.auto.max_distance';
export const SETTINGS_VALHALLA_MAX_DISTANCE_TRACE = 'service_limits.trace.max_distance';
export const SETTINGS_TILE_SERVER_AUTO_START = 'tile.server.auto.start';
export const SETTINGS_TILE_SERVER_PORT = 'tile.server.port';
export const SETTINGS_VALHALLA_ONLINE_URL = 'online_valhalla_url';
/** seconds the answers of the cache friendly requests stay fresh, whatever the server says */
export const SETTINGS_NETWORK_CACHE_MAX_AGE = 'network_cache_max_age';
export const DEFAULT_NETWORK_CACHE_MAX_AGE = 60 * 24 * 60 * 60;
export const SETTINGS_NAVIGATION_TILT = 'navigation_tilt';
export const SETTINGS_NAVIGATION_POSITION_OFFSET = 'navigation_position_offset';

export const SETTINGS_NAVIGATION_AUTO_ZOOM = 'navigation_auto_zoom';
export const SETTINGS_NAVIGATION_ZOOM_LOOK_AHEAD = 'navigation_zoom_look_ahead';
export const SETTINGS_NAVIGATION_ZOOM_DENSE_MANEUVER_DISTANCE = 'navigation_zoom_dense_maneuver_distance';
export const SETTINGS_NAVIGATION_ZOOM_MANEUVER_VISIBLE_DISTANCE = 'navigation_zoom_maneuver_visible_distance';
export const SETTINGS_NAVIGATION_ZOOM_MIN_LOOK_AHEAD = 'navigation_zoom_min_look_ahead';
export const SETTINGS_NAVIGATION_ZOOM_MAX_LOOK_AHEAD = 'navigation_zoom_max_look_ahead';
export const SETTINGS_NAVIGATION_ZOOM_MIN = 'navigation_zoom_min';
export const SETTINGS_NAVIGATION_ZOOM_MAX = 'navigation_zoom_max';
export const SETTINGS_NAVIGATION_ZOOM_FACTOR = 'navigation_zoom_factor';
export const SETTINGS_NAVIGATION_ZOOM_MANEUVER_FRAME_RATIO = 'navigation_zoom_maneuver_frame_ratio';
export const SETTINGS_NAVIGATION_UI_SCALE = 'navigation_ui_scale';
export const SETTINGS_NAVIGATION_ARROW_SCALE = 'navigation_arrow_scale';
export const SETTINGS_NAVIGATION_BACKGROUND_UPDATE_INTERVAL = 'navigation_background_update_interval';
export const SETTINGS_NAVIGATION_GPS_UPDATE_DISTANCE = 'navigation_gps_update_distance';
export const SETTINGS_NAVIGATION_MANEUVER_WAKE_DISTANCE = 'navigation_maneuver_wake_distance';
export const SETTINGS_NAVIGATION_SCREEN_REFRESH_INTERVAL = 'navigation_screen_refresh_interval';
export const SETTINGS_NAVIGATION_TURN_REFRESH_ANGLE = 'navigation_turn_refresh_angle';
export const SETTINGS_NAVIGATION_MANEUVER_REFRESH_DISTANCE = 'navigation_maneuver_refresh_distance';
export const SETTINGS_NAVIGATION_TURN_REFRESH_DELAY = 'navigation_turn_refresh_delay';
export const SETTINGS_NAVIGATION_BEARING_REFRESH_ANGLE = 'navigation_bearing_refresh_angle';
export const SETTINGS_NAVIGATION_SPEED_DROP_WAKE = 'navigation_speed_drop_wake';
export const SETTINGS_NAVIGATION_SPEED_DROP_WAKE_RATIO = 'navigation_speed_drop_wake_ratio';
export const SETTINGS_NAVIGATION_AUTO_PAUSE = 'navigation_auto_pause';
export const SETTINGS_NAVIGATION_AUTO_PAUSE_SPEED = 'navigation_auto_pause_speed';
export const SETTINGS_NAVIGATION_AUTO_PAUSE_DELAY = 'navigation_auto_pause_delay';
export const SETTINGS_NAVIGATION_RECORD_STATS = 'navigation_record_stats';
/** whether a navigation records its ride: off, record or ask. Replaces the on / off `navigation_record_track` */
export const SETTINGS_NAVIGATION_RECORD_MODE = 'navigation_record_mode';
export const LEGACY_SETTINGS_NAVIGATION_RECORD_TRACK = 'navigation_record_track';
export const SETTINGS_NAVIGATION_PAGES = 'navigation_pages';
/** the routing profile the directions panel last used */
export const SETTINGS_DEFAULT_DIRECTION_PROFILE = 'default_direction_profile';
export const SETTINGS_SHOW_TURN_OPTIONS = 'show_turn_options';
export const SETTINGS_SHOW_NO_ENTRY = 'show_no_entry';
export const SETTINGS_JUNCTION_LOOK_AHEAD = 'junction_look_ahead';
export const SETTINGS_NAVIGATION_PAGE = 'navigation_page';
export const SETTINGS_NAVIGATION_SUMMARY_DONE = 'navigation_summary_done';
export const SETTINGS_NAVIGATION_SURFACE_SPAN = 'navigation_surface_span';
export const SETTINGS_NAVIGATION_GRADE_LOOK_AHEAD = 'navigation_grade_look_ahead';
export const SETTINGS_NAVIGATION_ARROW_MARKER = 'navigation_arrow_marker';
export const SETTINGS_NAVIGATION_OFF_ROUTE_DISTANCE = 'navigation_off_route_distance';
export const SETTINGS_NAVIGATION_OFF_ROUTE_FIXES = 'navigation_off_route_fixes';
export const SETTINGS_NAVIGATION_AUTO_REROUTE = 'navigation_auto_reroute';
export const SETTINGS_NAVIGATION_AUTO_REROUTE_MAX_DISTANCE = 'navigation_auto_reroute_max_distance';

export const SETTINGS_ELEVATION_PROFILE_SMOOTH_WINDOW = 'elevation_profile_smooth_window';
export const SETTINGS_ELEVATION_PROFILE_FILTER_STEP = 'elevation_profile_filter_step';
export const SETTINGS_SHOW_ELEVATION_PROFILE_ASCENTS = 'show_elevation_profile_ascents';
export const SETTINGS_SHOW_ELEVATION_PROFILE_WAYPOINTS = 'chart_show_waypoints';
export const SETTINGS_SHOW_ELEVATION_PROFILE_GRADE_COLORS = 'show_elevation_profile_grade_colors';
export const SETTINGS_ELEVATION_PROFILE_ASCENTS_MIN_GAIN = 'elevation_profile_ascents_min_gain';
export const SETTINGS_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE = 'elevation_profile_ascents_dip_tolerance';
export const SETTINGS_ELEVATION_PROFILE_GRADE_STEP = 'elevation_profile_grade_step';
export const SETTINGS_ELEVATION_PROFILE_GRADE_SMOOTH = 'elevation_profile_grade_smooth';
export const SETTINGS_ELEVATION_PROFILE_GRADE_BASELINE = 'elevation_profile_grade_baseline';
export const SETTINGS_ELEVATION_PROFILE_GRADE_MIN_SECTION = 'elevation_profile_grade_min_section';

export const DEFAULT_VALHALLA_MAX_DISTANCE_PEDESTRIAN = 250000;
export const DEFAULT_VALHALLA_MAX_DISTANCE_BICYCLE = 500000;
export const DEFAULT_VALHALLA_MAX_DISTANCE_AUTO = 5000000;
export const DEFAULT_TILE_SERVER_AUTO_START = false;
export const DEFAULT_TILE_SERVER_PORT = 8081;
export const DEFAULT_VALHALLA_ONLINE_URL = 'https://valhalla1.openstreetmap.de';
export const DEFAULT_NAVIGATION_TILT = 45;
export const DEFAULT_NAVIGATION_POSITION_OFFSET = 0.3;

export const DEFAULT_NAVIGATION_AUTO_ZOOM = true;
/** seconds of road ahead the camera should frame at the current speed */
export const DEFAULT_NAVIGATION_ZOOM_LOOK_AHEAD = 30;
/** below this gap two maneuvers count as clustered, and the camera stays close even at speed */
export const DEFAULT_NAVIGATION_ZOOM_DENSE_MANEUVER_DISTANCE = 250;
/** past this the next maneuver is too far to be worth framing, and speed decides the zoom alone */
export const DEFAULT_NAVIGATION_ZOOM_MANEUVER_VISIBLE_DISTANCE = 2000;
/** floor, so crawling does not collapse the view onto the user's own dot */
export const DEFAULT_NAVIGATION_ZOOM_MIN_LOOK_AHEAD = 200;
export const DEFAULT_NAVIGATION_ZOOM_MAX_LOOK_AHEAD = 4000;
export const DEFAULT_NAVIGATION_ZOOM_MIN = 12;
export const DEFAULT_NAVIGATION_ZOOM_MAX = 17;
/** multiplies every look-ahead distance, not the zoom: zoom is log2, so scaling it means nothing physical */
export const DEFAULT_NAVIGATION_ZOOM_FACTOR = 1;
/** how much road past the next maneuver stays in frame when the camera zooms onto it */
export const DEFAULT_NAVIGATION_ZOOM_MANEUVER_FRAME_RATIO = 1.8;
/** scales the navigation widgets, buttons and sheet steps on top of the system font scale */
export const DEFAULT_NAVIGATION_UI_SCALE = 1;
export const DEFAULT_NAVIGATION_ARROW_SCALE = 0.8;
/** ms */
export const DEFAULT_NAVIGATION_BACKGROUND_UPDATE_INTERVAL = 5000;
/** meters the gps must move before reporting, 0 means report every fix */
export const DEFAULT_NAVIGATION_GPS_UPDATE_DISTANCE = 0;
export const DEFAULT_NAVIGATION_MANEUVER_WAKE_DISTANCE = 150;
/** seconds between the plain background refreshes that keep the map current on a long straight, 0 disables */
export const DEFAULT_NAVIGATION_SCREEN_REFRESH_INTERVAL = 120;
/** degrees: past this turn angle the map is worth refreshing again once the maneuver is behind us */
export const DEFAULT_NAVIGATION_TURN_REFRESH_ANGLE = 45;
/** meters past the maneuver at which the heading has settled and the map is worth showing again */
export const DEFAULT_NAVIGATION_MANEUVER_REFRESH_DISTANCE = 25;
/** seconds: cap on the wait for that distance, so stopping just past a turn still gets the refresh */
export const DEFAULT_NAVIGATION_TURN_REFRESH_DELAY = 10;
/** degrees of heading change since the last refresh worth a redraw, 0 disables. Roundabout exits swing 60-120° */
export const DEFAULT_NAVIGATION_BEARING_REFRESH_ANGLE = 60;
export const DEFAULT_NAVIGATION_SPEED_DROP_WAKE = true;
export const DEFAULT_NAVIGATION_SPEED_DROP_WAKE_RATIO = 0.5;
export const DEFAULT_NAVIGATION_AUTO_PAUSE = true;
export const DEFAULT_NAVIGATION_AUTO_PAUSE_SPEED = 0.5;
export const DEFAULT_NAVIGATION_AUTO_PAUSE_DELAY = 120;
export const DEFAULT_NAVIGATION_RECORD_STATS = true;
export const DEFAULT_NAVIGATION_RECORD_MODE: RideRecordMode = 'record';
/** the dock pages that are on, in order: ids of the route features' `navPages` */
export const DEFAULT_NAVIGATION_PAGES = 'climb,profile,ahead,trip';
export const DEFAULT_NAVIGATION_PAGE = '';
export const DEFAULT_NAVIGATION_SUMMARY_DONE = false;
/** meters of road ahead the surface widget covers, so the bar has a readable scale */
export const DEFAULT_NAVIGATION_SURFACE_SPAN = 2000;
/** meters of road the live grade averages over: the single point value is too twitchy to read */
export const DEFAULT_NAVIGATION_GRADE_LOOK_AHEAD = 100;
/** the next left and right turns the travel mode may take, as chips and stubs: off until asked for */
export const DEFAULT_SHOW_TURN_OPTIONS = false;
/** the streets the travel mode may not enter, and a no-entry ahead: on, it is a warning */
export const DEFAULT_SHOW_NO_ENTRY = true;
/** meters of road ahead the junction chips and stubs look at */
export const DEFAULT_JUNCTION_LOOK_AHEAD = 400;
/** while climbing, scope the mini chart to the ascent being climbed rather than the whole route */
export const DEFAULT_NAVIGATION_ARROW_MARKER = true;
/**
 * meters from the route past which a fix counts as off route. The gps accuracy is added on top, so
 * this is the margin over a *perfect* fix: a route drawn on a road the user walks beside still fits.
 */
export const DEFAULT_NAVIGATION_OFF_ROUTE_DISTANCE = 25;
/** consecutive fixes beyond that distance before we believe it: a single bad fix means nothing */
export const DEFAULT_NAVIGATION_OFF_ROUTE_FIXES = 3;
export const DEFAULT_NAVIGATION_AUTO_REROUTE = true;
/**
 * meters, straight line to the point we would send the user back to. Past this a way back is a
 * decision, not a detail, so it is offered instead of taken.
 */
export const DEFAULT_NAVIGATION_AUTO_REROUTE_MAX_DISTANCE = 1000;

export const DEFAULT_ELEVATION_PROFILE_SMOOTH_WINDOW = 3;
export const DEFAULT_ELEVATION_PROFILE_FILTER_STEP = 5;
export const DEFAULT_SHOW_ELEVATION_PROFILE_ASCENTS = true;
export const DEFAULT_SHOW_ELEVATION_PROFILE_WAYPOINTS = true;
export const DEFAULT_SHOW_ELEVATION_PROFILE_GRADE_COLORS = true;
export const DEFAULT_ELEVATION_PROFILE_ASCENTS_MIN_GAIN = 100;
export const DEFAULT_ELEVATION_PROFILE_ASCENTS_DIP_TOLERANCE = 80;
/**
 * Grade windows, all in meters. They are what decides how sharp the profile reads: the DEM resolves
 * around 30 m, so differentiating over less than that returns terrain noise, not slope.
 */
export const DEFAULT_ELEVATION_PROFILE_GRADE_STEP = 10;
export const DEFAULT_ELEVATION_PROFILE_GRADE_SMOOTH = 60;
export const DEFAULT_ELEVATION_PROFILE_GRADE_BASELINE = 100;
export const DEFAULT_ELEVATION_PROFILE_GRADE_MIN_SECTION = 150;
