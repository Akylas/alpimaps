/* Color e-ink: the e-ink look of Massif with color on what is wide, and black on what is thin. Param `eink_color`
   (0/1, off), read with `variant` = eink only. Everything here is an attachment of its own, drawn over Massif's
   (a property overridden on Massif's attachment would also repaint features its filter leaves out), so the
   widths, gaps and dashes of the tracks and trails are Massif's, to keep in step (massifAppRules.test.ts).
   Water, roads and waterways are one color per class, tracks one per grade, trails one per difficulty:
   red up to T3, blue from T4, the dash still says which. */
@eink_red: #d6241f;
@eink_orange: #f08a00;
@eink_yellow: #ffd400;
@eink_green: #1f9a45;
@eink_blue: #1f5fc4;
@eink_cyan: #86cdf0;
@eink_magenta: #c8168c;
@eink_green_tint: #9fe0b1;
@eink_cyan_tint: #86cdf0;
@eink_black: #000000;

#water[brunnel != 'tunnel']['param::variant' = 'eink']['param::eink_color' = 1] {
  ::eink_color_water {
    polygon-fill: @eink_cyan;
    polygon-emissive-strength: 1;
  }
  [zoom >= 10]::eink_color_water_outline {
    line-color: @eink_blue;
    line-width: linear([view::zoom], (10, 0.6), (16, 1.2));
    line-emissive-strength: 1;
  }
}

#waterway[zoom >= 8][brunnel != 'tunnel']['param::variant' = 'eink']['param::eink_color' = 1] {
  [intermittent != 1]::eink_color_waterway {
    line-cap: 'round';
    line-join: 'round';
    line-color: @eink_blue;
    line-width: exponential(1.3, [view::zoom], (8, (([class] = 'river' || [class] = 'canal') ? 1 : 0)), (12, (([class] = 'river' || [class] = 'canal') ? 2 : 1)), (16, (([class] = 'river' || [class] = 'canal') ? 3.5 : 2)), (20, (([class] = 'river' || [class] = 'canal') ? 8 : 4)));
    line-emissive-strength: 1;
  }
  [zoom >= 12][intermittent = 1]::eink_color_waterway_intermittent {
    line-color: @eink_blue;
    line-width: exponential(1.3, [view::zoom], (12, (([class] = 'river' || [class] = 'canal') ? 2 : 1)), (16, (([class] = 'river' || [class] = 'canal') ? 3.5 : 2)), (20, (([class] = 'river' || [class] = 'canal') ? 8 : 4)));
    line-dasharray: step([zoom], (12, '1,1.58'), (15, '1.78,3.56'), (18, '3.15,6.3'));
    line-emissive-strength: 1;
  }
}

#transportation[zoom >= 10][brunnel != 'tunnel'][brunnel != 'bridge'][ramp != 1]['param::variant' = 'eink']['param::eink_color' = 1] {
  [class = 'motorway']::eink_color_road_motorway {
    line-cap: 'round';
    line-join: 'round';
    line-color: @eink_red;
    line-width: @road_width_motorway;
    line-emissive-strength: 1;
  }
  [class = 'trunk']::eink_color_road_trunk {
    line-cap: 'round';
    line-join: 'round';
    line-color: @eink_orange;
    line-width: @road_width_trunk;
    line-emissive-strength: 1;
  }
  [class = 'primary']::eink_color_road_primary {
    line-cap: 'round';
    line-join: 'round';
    line-color: @eink_yellow;
    line-width: @road_width_primary;
    line-emissive-strength: 1;
  }
}

/* The edges of a track, Massif's gap and dashes (one per grade) and wider, for the color to show. */
@eink_track_gap: exponential(1.5, [view::zoom], (12, 1.6), (15, 3.52), (18, 8), (22, 32));
@eink_track_width: exponential(1.5, [view::zoom], (12, 2), (15, 2.8), (18, 3.8), (22, 5.6));
#transportation[zoom >= 'param::track_min_zoom'][class = 'track'][brunnel != 'tunnel']['param::variant' = 'eink']['param::eink_color' = 1] {
  [tracktype = 0]::eink_color_track_grade1,
  [tracktype = 'grade1']::eink_color_track_grade1 {
    line-join: 'round';
    line-color: @eink_green;
    line-gap-width: @eink_track_gap;
    line-width: @eink_track_width;
    line-dasharray: step([zoom], (12, '7.01,1.75'), (15, '11.29,2.82'), (18, '16.38,4.09'), (21, '21.8,5.45'));
    line-emissive-strength: 1;
  }
  [tracktype = 1]::eink_color_track_grade2,
  [tracktype = 'grade2']::eink_color_track_grade2 {
    line-join: 'round';
    line-color: @eink_green;
    line-gap-width: @eink_track_gap;
    line-width: @eink_track_width;
    line-dasharray: step([zoom], (12, '4.38,1.75'), (15, '7.06,2.82'), (18, '10.24,4.09'), (21, '13.63,5.45'));
    line-emissive-strength: 1;
  }
  [tracktype = 2]::eink_color_track_grade3,
  [tracktype = 'grade3']::eink_color_track_grade3 {
    line-join: 'round';
    line-color: @eink_orange;
    line-gap-width: @eink_track_gap;
    line-width: @eink_track_width;
    line-dasharray: step([zoom], (12, '2.63,1.75'), (15, '4.23,2.82'), (18, '6.14,4.09'), (21, '8.18,5.45'));
    line-emissive-strength: 1;
  }
  [tracktype = 3]::eink_color_track_grade4,
  [tracktype = 'grade4']::eink_color_track_grade4 {
    line-join: 'round';
    line-color: @eink_red;
    line-gap-width: @eink_track_gap;
    line-width: @eink_track_width;
    line-dasharray: step([zoom], (12, '1.75,1.75'), (15, '2.82,2.82'), (18, '4.09,4.09'), (21, '5.45,5.45'));
    line-emissive-strength: 1;
  }
  [tracktype = 4]::eink_color_track_grade5,
  [tracktype = 'grade5']::eink_color_track_grade5 {
    line-join: 'round';
    line-color: @eink_red;
    line-gap-width: @eink_track_gap;
    line-width: @eink_track_width;
    line-dasharray: step([zoom], (12, '1,1.63'), (15, '1.41,2.82'), (18, '2.05,4.09'), (21, '2.73,5.45'));
    line-emissive-strength: 1;
  }
  [tracktype = null]::eink_color_track_unknown {
    line-join: 'round';
    line-color: @eink_black;
    line-gap-width: @eink_track_gap;
    line-width: @eink_track_width;
    line-dasharray: step([zoom], (12, '2.63,1.75'), (15, '4.23,2.82'), (18, '6.14,4.09'), (21, '8.18,5.45'));
    line-emissive-strength: 1;
  }
}

/* The trails, Massif's dashes (T2 and T4 share one, T3, T5 and T6 another) and a little wider. The plates stay black. */
@eink_trail_width: exponential(1.3, [view::zoom], (12, 1.4), (15, 2.4), (18, 4.2));
#transportation[zoom >= 'param::path_min_zoom'][brunnel != 'tunnel']['param::trails' = 1]['param::variant' = 'eink']['param::eink_color' = 1] {
  [subclass = 'path'][sac_scale != 'mountain_hiking'][sac_scale != 1][sac_scale != 'demanding_mountain_hiking'][sac_scale != 2][sac_scale != 'alpine_hiking'][sac_scale != 3][sac_scale != 'demanding_alpine_hiking'][sac_scale != 4][sac_scale != 'difficult_alpine_hiking'][sac_scale != 5]::eink_color_trail_t1,
  [subclass = 'bridleway'][sac_scale != 'mountain_hiking'][sac_scale != 1][sac_scale != 'demanding_mountain_hiking'][sac_scale != 2][sac_scale != 'alpine_hiking'][sac_scale != 3][sac_scale != 'demanding_alpine_hiking'][sac_scale != 4][sac_scale != 'difficult_alpine_hiking'][sac_scale != 5]::eink_color_trail_t1 {
    line-join: 'round';
    line-color: @eink_red;
    line-width: @eink_trail_width;
    line-dasharray: step([zoom], (12, '3.2,1.6'), (14, '5.6,2.8'), (16, '8.37,4.18'));
    line-emissive-strength: 1;
  }
  [subclass = 'path'][sac_scale = 'mountain_hiking']::eink_color_trail_t2,
  [subclass = 'path'][sac_scale = 1]::eink_color_trail_t2,
  [subclass = 'bridleway'][sac_scale = 'mountain_hiking']::eink_color_trail_t2,
  [subclass = 'bridleway'][sac_scale = 1]::eink_color_trail_t2 {
    line-join: 'round';
    line-color: @eink_red;
    line-width: @eink_trail_width;
    line-dasharray: step([zoom], (12, '2,1.2'), (14, '3.5,2.1'), (16, '5.23,3.14'));
    line-emissive-strength: 1;
  }
  [subclass = 'path'][sac_scale = 'demanding_mountain_hiking']::eink_color_trail_t3,
  [subclass = 'path'][sac_scale = 2]::eink_color_trail_t3,
  [subclass = 'bridleway'][sac_scale = 'demanding_mountain_hiking']::eink_color_trail_t3,
  [subclass = 'bridleway'][sac_scale = 2]::eink_color_trail_t3 {
    line-join: 'round';
    line-color: @eink_red;
    line-width: @eink_trail_width;
    line-dasharray: step([zoom], (12, '1,1'), (14, '1.4,2.1'), (16, '2.09,3.14'));
    line-emissive-strength: 1;
  }
  [subclass = 'path'][sac_scale = 'alpine_hiking']::eink_color_trail_t4,
  [subclass = 'path'][sac_scale = 3]::eink_color_trail_t4,
  [subclass = 'bridleway'][sac_scale = 'alpine_hiking']::eink_color_trail_t4,
  [subclass = 'bridleway'][sac_scale = 3]::eink_color_trail_t4 {
    line-join: 'round';
    line-color: @eink_blue;
    line-width: @eink_trail_width;
    line-dasharray: step([zoom], (12, '2,1.2'), (14, '3.5,2.1'), (16, '5.23,3.14'));
    line-emissive-strength: 1;
  }
  [subclass = 'path'][sac_scale = 'demanding_alpine_hiking']::eink_color_trail_t5,
  [subclass = 'path'][sac_scale = 4]::eink_color_trail_t5,
  [subclass = 'path'][sac_scale = 'difficult_alpine_hiking']::eink_color_trail_t5,
  [subclass = 'path'][sac_scale = 5]::eink_color_trail_t5,
  [subclass = 'bridleway'][sac_scale = 'demanding_alpine_hiking']::eink_color_trail_t5,
  [subclass = 'bridleway'][sac_scale = 4]::eink_color_trail_t5,
  [subclass = 'bridleway'][sac_scale = 'difficult_alpine_hiking']::eink_color_trail_t5,
  [subclass = 'bridleway'][sac_scale = 5]::eink_color_trail_t5 {
    line-join: 'round';
    line-color: @eink_blue;
    line-width: @eink_trail_width;
    line-dasharray: step([zoom], (12, '1,1'), (14, '1.4,2.1'), (16, '2.09,3.14'));
    line-emissive-strength: 1;
  }
}

/* The lines of the ferries (the dash is Massif's) and of the ski lifts, a little wider. */
#transportation[zoom >= 8][class = 'ferry']['param::variant' = 'eink']['param::eink_color' = 1]::eink_color_ferry {
  line-color: @eink_blue;
  line-width: exponential(1.5, [view::zoom], (14, 1), (20, 2));
  line-opacity: linear([view::zoom], (8, 0), (10, 1));
  line-dasharray: step([zoom], (8, ''), (13, '7.01,2.34'));
  line-emissive-strength: 1;
}
#transportation[zoom >= 12][class = 'aerialway']['param::variant' = 'eink']['param::eink_color' = 1]::eink_color_aerialway {
  line-color: @eink_magenta;
  line-width: exponential(1.5, [view::zoom], (12, 0.8), (15, 1.4), (20, 2.4));
  line-emissive-strength: 1;
}

/* A light wash over the parks and the pitches: their patterns still say what they are. */
#landuse[zoom >= 9][layer = null]['param::variant' = 'eink']['param::eink_color' = 1] {
  [class = 'park']::eink_color_park,
  [class = 'garden']::eink_color_park,
  [class = 'stadium']::eink_color_park,
  [class = 'theme_park']::eink_color_park,
  [class = 'zoo']::eink_color_park,
  [class = 'cemetery']::eink_color_park {
    polygon-fill: @eink_green_tint;
    polygon-opacity: 0.5;
    polygon-emissive-strength: 1;
  }
  [class = 'pitch']::eink_color_pitch,
  [class = 'track']::eink_color_pitch,
  [class = 'playground']::eink_color_pitch {
    polygon-fill: @eink_cyan_tint;
    polygon-opacity: 0.5;
    polygon-emissive-strength: 1;
  }
}
#landcover['param::variant' = 'eink']['param::eink_color' = 1] {
  [subclass = 'allotments']::eink_color_park,
  [subclass = 'recreation_ground']::eink_color_park,
  [subclass = 'village_green']::eink_color_park,
  [subclass = 'garden']::eink_color_park,
  [subclass = 'park']::eink_color_park,
  [subclass = 'golf_course']::eink_color_park {
    polygon-fill: @eink_green_tint;
    polygon-opacity: 0.5;
    polygon-emissive-strength: 1;
  }
}
