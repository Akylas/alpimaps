/* The waymarked routes of the Cairn tiles (`route` layer: class bicycle/hiking/foot, network 1 international to 4 local).
   Replaces Massif's two route rules, patched out of style.mss by scripts/massif-app-routes.mjs: those drew every route from
   zoom 9 in one pink or blue, in no variant but outdoor and topo. Params: `show_routes` (0/1, off, the map button) and
   `routes_type` (0 all, 1 bicycle, 2 hiking). Zoom as in the osm styles (and the tiles' own minzoom): the longer the route,
   the earlier. Drawn opaque, over the roads (scripts/massif-app-layers.mjs puts them there). The color is the way color of
   the route's osmc `symbol` (its first segment: `yellow:white:yellow_bar` is yellow); a route with none, a white one or a
   symbol that is a table id (a number: tiles built with --route_symbol_id) is a neutral slate for a hike (an unmarked one,
   not one of the reds) and the blue of its network for a bike. Near black on e-ink, unless `eink_color`. The `ref` is a label on a plate along the
   line (`route_shields`, on), its border the route's color. `selected_osmid`: the route to highlight, thicker in a white casing. */
@route_hiking_plain: hsl(210, 10%, 42%);
@route_bicycle_1: hsl(250, 70%, 42%);
@route_bicycle_2: hsl(225, 75%, 48%);
@route_bicycle_3: hsl(200, 85%, 45%);
@route_way_red: hsl(0, 80%, 48%);
@route_way_blue: hsl(215, 85%, 50%);
@route_way_green: hsl(135, 65%, 36%);
@route_way_yellow: hsl(48, 100%, 50%);
@route_way_orange: hsl(28, 95%, 50%);
@route_way_purple: hsl(285, 60%, 45%);
@route_way_brown: hsl(25, 55%, 34%);
@route_way_black: hsl(0, 0%, 12%);
@route_way_gray: hsl(0, 0%, 48%);
@route_way: replace(replace([symbol], '^\\d+$', ''), '(:|_).*', '');
@route_network_bicycle: (([network] = 1) ? @route_bicycle_1 : (([network] = 2) ? @route_bicycle_2 : (([network] = 3) ? @route_bicycle_3 : @route_bicycle_stroke)));
@route_hiking_colored: (((@route_way = 'red')) ? @route_way_red : (((@route_way = 'blue')) ? @route_way_blue : (((@route_way = 'green')) ? @route_way_green : (((@route_way = 'yellow')) ? @route_way_yellow : (((@route_way = 'orange')) ? @route_way_orange : (((@route_way = 'purple')) ? @route_way_purple : (((@route_way = 'brown')) ? @route_way_brown : (((@route_way = 'black')) ? @route_way_black : (((@route_way = 'gray' || @route_way = 'grey')) ? @route_way_gray : @route_hiking_plain)))))))));
@route_color_hiking: (([param::variant] = 'eink') ? (([param::eink_color] = 1) ? @route_hiking_colored : #1a1a1a) : @route_hiking_colored);
@route_bicycle_colored: (((@route_way = 'red')) ? @route_way_red : (((@route_way = 'blue')) ? @route_way_blue : (((@route_way = 'green')) ? @route_way_green : (((@route_way = 'yellow')) ? @route_way_yellow : (((@route_way = 'orange')) ? @route_way_orange : (((@route_way = 'purple')) ? @route_way_purple : (((@route_way = 'brown')) ? @route_way_brown : (((@route_way = 'black')) ? @route_way_black : (((@route_way = 'gray' || @route_way = 'grey')) ? @route_way_gray : @route_network_bicycle)))))))));
@route_color_bicycle: (([param::variant] = 'eink') ? (([param::eink_color] = 1) ? @route_bicycle_colored : #1a1a1a) : @route_bicycle_colored);
@route_selected: (([param::selected_osmid] = [osmid]) ? 1 : 0);
@route_width: linear([view::zoom], (9, (([network] = 1 || [network] = 2) ? 2 : 1.2)), (14, (([network] = 1 || [network] = 2) ? 5 : 3.5)), (18, 8)) + 2 * @route_selected;
// only the lens dims the routes, to read what it focuses
@route_opacity: (([param::route_focus] = 1) ? 0.35 : 1);
#route['param::show_routes' = 1]['param::routes_type' != 2][class = 'bicycle'][network = 1][zoom >= 5]::route_bicycle,
#route['param::show_routes' = 1]['param::routes_type' != 2][class = 'bicycle'][network = 2][zoom >= 6]::route_bicycle,
#route['param::show_routes' = 1]['param::routes_type' != 2][class = 'bicycle'][network = 3][zoom >= 9]::route_bicycle,
#route['param::show_routes' = 1]['param::routes_type' != 2][class = 'bicycle'][network >= 4][zoom >= 10]::route_bicycle {
  line-join: 'round';
  line-cap: 'round';
  line-color: @route_color_bicycle;
  line-border-color: #ffffff;
  line-border-width: (1.5 * @route_selected);
  line-width: @route_width;
  line-opacity: @route_opacity;
  line-emissive-strength: (([param::lighting] = 0) ? 1 : 0.5);
}
#route['param::show_routes' = 1]['param::routes_type' != 1][class != 'bicycle'][network = 1][zoom >= 5]::route_hiking,
#route['param::show_routes' = 1]['param::routes_type' != 1][class != 'bicycle'][network = 2][zoom >= 8]::route_hiking,
#route['param::show_routes' = 1]['param::routes_type' != 1][class != 'bicycle'][network = 3][zoom >= 9]::route_hiking,
#route['param::show_routes' = 1]['param::routes_type' != 1][class != 'bicycle'][network >= 4][zoom >= 10]::route_hiking {
  line-join: 'round';
  line-cap: 'round';
  line-color: @route_color_hiking;
  line-border-color: #ffffff;
  line-border-width: (1.5 * @route_selected);
  line-width: @route_width;
  line-opacity: @route_opacity;
  line-emissive-strength: (([param::lighting] = 0) ? 1 : 0.5);
}
@route_label_color: (([class] = 'bicycle') ? @route_color_bicycle : @route_color_hiking);
// the ref on a plate along the route, as the road shields are: networks 1-2 from zoom 11, 3 from 12, the local ones from 14
#route['param::show_routes' = 1]['param::route_shields' = 1]['param::routes_type' != 2][class = 'bicycle'][ref != null][network <= 2][zoom >= 11]::route_label,
#route['param::show_routes' = 1]['param::route_shields' = 1]['param::routes_type' != 2][class = 'bicycle'][ref != null][network = 3][zoom >= 12]::route_label,
#route['param::show_routes' = 1]['param::route_shields' = 1]['param::routes_type' != 2][class = 'bicycle'][ref != null][network >= 4][zoom >= 14]::route_label,
#route['param::show_routes' = 1]['param::route_shields' = 1]['param::routes_type' != 1][class != 'bicycle'][ref != null][network <= 2][zoom >= 11]::route_label,
#route['param::show_routes' = 1]['param::route_shields' = 1]['param::routes_type' != 1][class != 'bicycle'][ref != null][network = 3][zoom >= 12]::route_label,
#route['param::show_routes' = 1]['param::route_shields' = 1]['param::routes_type' != 1][class != 'bicycle'][ref != null][network >= 4][zoom >= 14]::route_label {
  text-placement: 'billboard-line-repeat';
  text-spacing: @road_shield_spacing;
  text-name: [ref];
  text-face-name: @font_bold;
  text-size: @road_size;
  text-character-spacing: @road_shield_character_spacing;
  text-collision-padding: (1 * 2);
  text-fill: #1a1a1a;
  text-occlusion-opacity: (([param::label_occlusion] = 0) ? 1 : 0.1);
  text-placement-priority: 21900000;
  text-min-distance: @road_shield_spacing;
  text-background-fill: #ffffff;
  text-background-border-fill: @route_label_color;
  text-background-border-width: 1.5;
  text-background-radius: 4.58;
  text-background-padding-x: 2.5;
  text-background-padding-y: 0.5;
}
