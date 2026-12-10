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
    line-color: @eink_cyan;
    line-width: exponential(1.3, [view::zoom], (8, (([class] = 'river' || [class] = 'canal') ? 1 : 0)), (12, (([class] = 'river' || [class] = 'canal') ? 2 : 1)), (16, (([class] = 'river' || [class] = 'canal') ? 3.5 : 2)), (20, (([class] = 'river' || [class] = 'canal') ? 8 : 4)));
    line-emissive-strength: 1;
  }
  [zoom >= 12][intermittent = 1]::eink_color_waterway_intermittent {
    line-color: @eink_cyan;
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

/* The edges of a track: a tight gap (Massif's e-ink one doubles the other looks', and its white halo hid the map
   around every track; scripts/massif-eink-color.mjs narrows both and Massif's edges), Massif's dashes (one per grade),
   edges a little wider than its own for the color to show. */
@eink_track_gap: exponential(1.5, [view::zoom], (12, 0.6), (15, 1.2), (18, 3), (22, 12));
@eink_track_width: exponential(1.5, [view::zoom], (12, 1.1), (15, 1.7), (18, 2.6), (22, 4.4));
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

/* The trails, Massif's dashes (T2 and T4 share one, T3, T5 and T6 another) at the width the script gives Massif's own with
   eink_color, so that its black does not show under them. The plates stay black. */
@eink_trail_width: exponential(1.3, [view::zoom], (12, 0.9), (15, 1.5), (18, 2.6));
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

/* The ski pistes of the Cairn tiles (class piste, from zoom 14; Massif draws none), thin: by difficulty as on the
   slopes, the nordic ones dashed in orange. A downhill piste without difficulty is left out. Only with show_pistes. */
@eink_piste_width: linear([view::zoom], (14, 1.2), (18, 2.6));
#transportation[zoom >= 14][class = 'piste']['param::show_pistes' = 1]['param::variant' = 'eink']['param::eink_color' = 1] {
  [type = 'downhill'][difficulty = 'novice']::eink_color_piste_novice {
    line-color: @eink_green;
    line-width: @eink_piste_width;
    line-cap: 'round';
    line-join: 'round';
    line-emissive-strength: 1;
  }
  [type = 'downhill'][difficulty = 'easy']::eink_color_piste_easy {
    line-color: @eink_blue;
    line-width: @eink_piste_width;
    line-cap: 'round';
    line-join: 'round';
    line-emissive-strength: 1;
  }
  [type = 'downhill'][difficulty = 'intermediate']::eink_color_piste_intermediate {
    line-color: @eink_red;
    line-width: @eink_piste_width;
    line-cap: 'round';
    line-join: 'round';
    line-emissive-strength: 1;
  }
  [type = 'downhill'][difficulty = 'advanced']::eink_color_piste_advanced,
  [type = 'downhill'][difficulty = 'expert']::eink_color_piste_advanced {
    line-color: @eink_black;
    line-width: @eink_piste_width;
    line-cap: 'round';
    line-join: 'round';
    line-emissive-strength: 1;
  }
  [type = 'nordic']::eink_color_piste_nordic {
    line-color: @eink_orange;
    line-width: @eink_piste_width;
    line-cap: 'round';
    line-join: 'round';
    line-emissive-strength: 1;
    line-dasharray: '5,3';
  }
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

/* The pattern sprites in color: Massif's sprites, drawn in their color (scripts/massif-eink-color-sprites.mjs, a tint
   would multiply their dark grey), on the same features and from the same zooms. They are drawn over Massif's own,
   which stays under them and darkens their edge a little. */
#landcover['param::variant' = 'eink']['param::eink_color' = 1] {
  [zoom >= 'param::forest_pattern_zoom'][zoom >= 7][class = 'wood']::eink_color_wood_pattern {
    polygon-pattern-file: url('icons/pattern-wood-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
  [zoom >= 'param::scrub_pattern_zoom'][zoom >= 10][subclass = 'scrub']::eink_color_scrub_pattern,
  [zoom >= 'param::scrub_pattern_zoom'][zoom >= 10][subclass = 'heath']::eink_color_scrub_pattern {
    polygon-pattern-file: url('icons/pattern-scrub-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
  [zoom >= 14][class = 'grass'][subclass != 'scrub'][subclass != 'heath'][subclass != 'park'][subclass != 'garden'][subclass != 'village_green'][subclass != 'recreation_ground'][subclass != 'allotments'][subclass != 'golf_course']::eink_color_grass_pattern {
    polygon-pattern-file: url('icons/pattern-grass-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
  [zoom >= 14][subclass = 'park']::eink_color_park_pattern,
  [zoom >= 14][subclass = 'garden']::eink_color_park_pattern,
  [zoom >= 14][subclass = 'village_green']::eink_color_park_pattern,
  [zoom >= 14][subclass = 'recreation_ground']::eink_color_park_pattern,
  [zoom >= 14][subclass = 'allotments']::eink_color_park_pattern {
    polygon-pattern-file: url('icons/pattern-park-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
  [zoom >= 14][subclass = 'golf_course']::eink_color_golf_pattern {
    polygon-pattern-file: url('icons/pattern-golf-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
  [zoom >= 12][subclass = 'vineyard']::eink_color_vineyard_pattern {
    polygon-pattern-file: url('icons/pattern-vineyard-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
  [zoom >= 12][subclass = 'orchard']::eink_color_orchard_pattern,
  [zoom >= 12][subclass = 'plant_nursery']::eink_color_orchard_pattern {
    polygon-pattern-file: url('icons/pattern-orchard-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
  [zoom >= 12][class = 'farmland'][subclass != 'vineyard'][subclass != 'orchard'][subclass != 'plant_nursery']::eink_color_farmland_pattern {
    polygon-pattern-file: url('icons/pattern-farmland-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
  [zoom >= 10][class = 'sand']::eink_color_sand_pattern {
    polygon-pattern-file: url('icons/pattern-sand-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
  [zoom >= 'param::rock_pattern_zoom'][zoom >= 7][class = 'rock']::eink_color_rock_pattern {
    polygon-pattern-file: url('icons/pattern-rock-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
  [zoom >= 'param::wetland_pattern_zoom'][zoom >= 7][class = 'wetland']::eink_color_wetland_pattern {
    polygon-pattern-file: url('icons/pattern-wetland-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
  [zoom >= 10][class = 'ice']::eink_color_glacier_pattern {
    polygon-pattern-file: url('icons/pattern-glacier-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
}
#landuse[layer = null]['param::variant' = 'eink']['param::eink_color' = 1] {
  [zoom >= 14][class = 'park']::eink_color_park_pattern,
  [zoom >= 14][class = 'garden']::eink_color_park_pattern,
  [zoom >= 14][class = 'stadium']::eink_color_park_pattern,
  [zoom >= 14][class = 'theme_park']::eink_color_park_pattern,
  [zoom >= 14][class = 'zoo']::eink_color_park_pattern {
    polygon-pattern-file: url('icons/pattern-park-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
  [zoom >= 14][class = 'cemetery']::eink_color_cemetery_pattern {
    polygon-pattern-file: url('icons/pattern-cemetery-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
  [zoom >= 14][class = 'pitch']::eink_color_pitch_pattern,
  [zoom >= 14][class = 'track']::eink_color_pitch_pattern,
  [zoom >= 14][class = 'playground']::eink_color_pitch_pattern {
    polygon-pattern-file: url('icons/pattern-pitch-eink-color.png');
    polygon-pattern-emissive-strength: 1;
  }
}
#water[brunnel != 'tunnel']['param::variant' = 'eink']['param::eink_color' = 1]::eink_color_water_pattern {
  polygon-pattern-file: url('icons/pattern-water-eink-color.png');
  polygon-pattern-emissive-strength: 1;
}
