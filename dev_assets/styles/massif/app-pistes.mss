/* The ski pistes of the Cairn tiles (`transportation` class piste, from zoom 14; Massif draws none), every look but
   e-ink, which eink-color.mss has them for. Param `show_pistes` (0/1, off). Listed BEFORE style.mss so they draw under
   the roads and the trails of Massif, over the landcover: translucent, solid (the trails are dashed), by difficulty as on
   the slopes: novice green, easy blue, intermediate red, advanced and expert black, the nordic ones dashed in orange.
   A downhill piste without difficulty, the hikes and the ski tours are left out. Lighter by night. */
@piste_novice: linear([view::brightness], (0.25, hsl(130, 50%, 52%)), (0.3, hsl(130, 60%, 36%)));
@piste_easy: linear([view::brightness], (0.25, hsl(205, 75%, 62%)), (0.3, hsl(205, 85%, 46%)));
@piste_intermediate: linear([view::brightness], (0.25, hsl(0, 70%, 62%)), (0.3, hsl(0, 78%, 46%)));
@piste_advanced: linear([view::brightness], (0.25, hsl(0, 0%, 72%)), (0.3, hsl(0, 0%, 12%)));
@piste_nordic: linear([view::brightness], (0.25, hsl(30, 90%, 62%)), (0.3, hsl(30, 95%, 46%)));
@piste_width: linear([view::zoom], (14, 1.6), (18, 3.6));
#transportation[zoom >= 14][class = 'piste']['param::show_pistes' = 1]['param::variant' != 'eink'] {
  [type = 'downhill'][difficulty = 'novice']::app_piste_novice {
    line-color: @piste_novice;
    line-width: @piste_width;
    line-opacity: 0.8;
    line-cap: 'round';
    line-join: 'round';
    line-emissive-strength: (([param::lighting] = 0) ? 1 : 0.4);
  }
  [type = 'downhill'][difficulty = 'easy']::app_piste_easy {
    line-color: @piste_easy;
    line-width: @piste_width;
    line-opacity: 0.8;
    line-cap: 'round';
    line-join: 'round';
    line-emissive-strength: (([param::lighting] = 0) ? 1 : 0.4);
  }
  [type = 'downhill'][difficulty = 'intermediate']::app_piste_intermediate {
    line-color: @piste_intermediate;
    line-width: @piste_width;
    line-opacity: 0.8;
    line-cap: 'round';
    line-join: 'round';
    line-emissive-strength: (([param::lighting] = 0) ? 1 : 0.4);
  }
  [type = 'downhill'][difficulty = 'advanced']::app_piste_advanced,
  [type = 'downhill'][difficulty = 'expert']::app_piste_advanced {
    line-color: @piste_advanced;
    line-width: @piste_width;
    line-opacity: 0.8;
    line-cap: 'round';
    line-join: 'round';
    line-emissive-strength: (([param::lighting] = 0) ? 1 : 0.4);
  }
  [type = 'nordic']::app_piste_nordic {
    line-color: @piste_nordic;
    line-width: @piste_width;
    line-opacity: 0.8;
    line-cap: 'round';
    line-join: 'round';
    line-dasharray: '5,3';
    line-emissive-strength: (([param::lighting] = 0) ? 1 : 0.4);
  }
}
