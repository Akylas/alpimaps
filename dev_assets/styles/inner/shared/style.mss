// The text faces come from the DEVICE - the style packages none. The SDK resolves an unpackaged
// face-name through SystemFontUtils, which reads a trailing weight and style off the name: on iOS
// CoreText answers 'Helvetica Neue Medium' with HelveticaNeue-Medium, on Android the alias table
// maps the family to Roboto and the suffixes pick Roboto-Medium. 'Helvetica Neue Regular' would
// drop to plain Helvetica on iOS, so the regular weight is the bare family name.
@font_face:'Helvetica Neue';
@mont: @font_face;
@mont_md: @font_face + ' Medium';
@mont_bd: @font_face + ' Bold';
@mont_it: @font_face + ' Medium Italic';

// The app's icon font, handed to the decoder as a fallback font (APP_FONTS in MapModule.ts).
// [style.mapFontFamily] reaches Material Design Icons the same way.
@osm: 'osm';

@standard-halo-radius: 2;
@standard-halo-fill: #f2f5f888;
@wrap_characters: '-_';

@name: [name:[param::lang]] || [name_int] || [name:en] || [name] || [ref];

@hiking_route_fill:[network] = 4 ? yellow:   [network] <= 3 ? red:   #8800ff;
@hiking_route_dasharray: none;
@route_width: linear([view::zoom], (4, 0.3), (14, 1.1), (15, 1.2), (18, 3));
@route_casing_width: linear([view::zoom], (4, 1), (18, 3));
@biking_route_fill: [network] = 1 ? #c70000:  #6000eb;
@biking_route_dasharray: 10, 6;
@biking_route_width: linear([view::zoom], (4, 1), (14, 1.5), (15, 1.5), (18, 3));
@route_text_width :linear([view::zoom], (13, 8.0), (18, 12.0));
@route_text_dy :2;

@route_label_fill: #000;
@route_label_width: linear([view::zoom], (15, 8), (20, 11));
@route_label_halo_radius: 0.5;
@route_label_halo: #f2f5f8;

@symbolColorPrep: replace([symbol], '(:|_).*', '');
@symbolColor: @symbolColorPrep = 'white' ? @hiking_route_fill : @symbolColorPrep = '' ? @hiking_route_fill : @symbolColorPrep;
@biking_symbolColor: @symbolColorPrep = 'white' ? @biking_route_fill : @symbolColorPrep = '' ? @biking_route_fill : @symbolColorPrep;
@routeOffset: [network] > 2 ? 2- [network] : [network];

@shield-size: 8;
@shield-line-spacing: -1.50; // -0.15 em
//@shield-spacing: 160;
@shield-repeat-distance: 100;
//@shield-margin: 40;
@shield-clip: false;

@pedestrian_line_width: linear([view::zoom], (16, 2), (18, 4));
@bicycle_line_width: linear([view::zoom], (16, 2), (18, 4));
@default_icon_size: [style.iconSize] = 'osm' ? 16 : 20;

@default_icon_dx : [style.iconDx] = 'osm' ? 0 : -2;

@itemColor: [color] ? [color] : [param::main_color];
@lineColor: [color] ? [color] : [param::main_darker_color];
@editing_dash: 12, 8;
@non_editing_dash: none;

@itemContrastColor: brightness(color([style.color] ? [style.color]:@itemColor)) > 160 ? #33333388 : #f2f5f888;

@itemLineOpacity: linear([view::zoom], (16, 1), (19, 1), (22, 0.3)) *([param::editing_id]=[id] ? 0.5 :1);
@itemBackLineOpacity: linear([view::zoom], (16, 1), (19, 1), (22, 0.3));
// a selected route is the one you are following: it must stay readable at navigation zooms,
// where the generic item fade would drop it to 0.3
@itemSelectedLineOpacity: linear([view::zoom], (13, 1), (18, 0.9));
@itemSelectedBackLineOpacity: linear([view::zoom], (13, 1), (18, 0.9));

// directions are the computed navigation route. Kept as variables so the eink theme can raise
// their contrast, and barely faded at high zoom for the same reason as the selected item above
@directions_casing_color: #787E7B;
@directions_line_color: #ACB0AE;
@directions_arrow_color: #ACB0AE;
@directions_selected_arrow_color: #B3CEFF;
// the casing stays solid so the route always reads as a distinct band, while the fill turns
// translucent when zoomed in so the road and its type stay visible underneath it
@directions_casing_opacity: 1;
@directions_line_opacity: linear([view::zoom], (15, 1), (18, 0.55));
// wide enough to follow at a glance while moving, and growing with zoom like a real navigation line
@directions_casing_width: [class=auto] ? linear([view::zoom], (10, 8), (16, 16), (18, 22)) : linear([view::zoom], (10, 6), (16, 13), (18, 18));
@directions_line_width: [class=auto] ? linear([view::zoom], (10, 5), (16, 11), (18, 15)) : linear([view::zoom], (10, 4), (16, 9), (18, 12));
@directions_arrow_size: linear([view::zoom], (14, 5), (18, 9));

// the stops of a transit line (the line details page): the line's own colour inside a dark outline, the selected
// one white and bigger. The eink theme turns them into black and white rings, a colour means nothing there
@transit_stop_fill: [color] ? [color] : [param::default_transit_color];
@transit_stop_selected_fill: #ffffff;
@transit_stop_border_color: #1c1b1f;
@transit_stop_border_width: 2;

// the navigation layer, ie the route actually being followed. Same widths as a computed route, so
// entering navigation does not resize the line under the user, but its own colours and dashes
// white outline and arrows: the followed route has to stand out of any map, imagery included
@nav_casing_color: #ffffff;
@nav_border_width: linear([view::zoom], (10, 1.5), (16, 3), (18, 4));
@nav_line_color: [param::main_color];
@nav_arrow_color: #ffffff;
// the maneuver arrows, over the route: the fill as wide as the route with its white outline, the
// casing wider still, else the route's outline shows past the arrow and it reads as under the route
@nav_maneuver_color: #ffffff;
@nav_maneuver_casing_color: [param::main_darker_color];
@nav_arrow_scale: [param::nav_arrow_scale];
@nav_maneuver_width: linear([view::zoom], (12, 8), (16, 15), (18, 20)) * @nav_arrow_scale;
@nav_maneuver_casing_width: linear([view::zoom], (12, 12), (16, 21), (18, 28)) * @nav_arrow_scale;
@nav_detour_color: [param::main_darker_color];
@nav_detour_dash: 18, 10;
@nav_connector_color: [param::main_darker_color];
@nav_connector_width: linear([view::zoom], (10, 2), (16, 4));
@nav_connector_dash: 2, 8;
@nav_original_color: #787E7B;
@nav_original_width: linear([view::zoom], (10, 2), (16, 3));
@nav_original_dash: 8, 6;
// the trace of the ride being recorded, over the route: red like a recording light, with the route's white
// outline so it stands out of a route of its own colour as well as of the map
@rec_color: #E5484D;
@rec_casing_color: #ffffff;
@rec_width: linear([view::zoom], (10, 2.5), (16, 4.5), (18, 6));
// the line plus a border each side: 1, 2 and 3 at these zooms
@rec_case_width: linear([view::zoom], (10, 4.5), (16, 8.5), (18, 12));
