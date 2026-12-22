<script lang="ts">
    // The settings of a travel profile of the route planner, as a popover (COMPONENTS.md, "Profile settings popover"): a fixed header (the profile,
    // how many settings changed, reset all), the activity row, then the settings in sections, one open at a time. The panel is the system's on
    // iOS (see `_action-menu.scss`). The values live in the planner: this asks for them and tells it what changed.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { View } from '@nativescript/core';
    import { tick } from 'svelte';
    import { l, lc } from '~/helpers/locale';
    import { screenHeightDips, fonts } from '~/variables';
    import ChoiceBar from '~/components/ui/ChoiceBar.svelte';
    import SettingRow from '~/components/ui/SettingRow.svelte';
    import { MENU_WIDTH_ITEM } from '~/components/ui/menuLayout';
    import { relayoutPopover } from '~/components/ui/relayoutPopover';
    import type { ValhallaProfile } from '~/utils/routing';
    import { type SettingRow as ProfileSetting, buildSettingRow, fromSliderValue, profileSections, settingCaptions, settingScale } from './profileSettings';

    export let profile: ValhallaProfile;
    export let title: string;
    /** a Phosphor glyph */
    export let icon: string;
    /** the activities of the profile (walk: normal, mountain, running), none for car */
    export let activities: { value: string; icon: string; title: string }[] = null;
    export let activity: string = null;
    export let onActivity: (value: string) => void = null;
    /** what a setting is at now and where it starts */
    export let getValues: (key: string) => { value: number | boolean; defaultValue: number | boolean };
    /** a value, or null to put the setting back where it starts */
    export let setValue: (key: string, value: number | boolean | null) => void;
    export let onResetAll: () => void;
    export let onInfo: (key: string) => void = null;

    const HEADER = 60;
    const ACTIVITIES = 52;
    const SECTION = 48;
    const ROW_HEIGHT = __ANDROID__ ? 110 : 96;
    const SWITCH_ROW = 60;

    const sections = profileSections(profile);
    // asked again when something changed, the planner holds the values
    let revision = 0;
    function buildRows(..._dependencies: unknown[]) {
        return Object.fromEntries(
            sections.flatMap((section) =>
                section.keys.map((key) => {
                    const { value, defaultValue } = getValues(key);
                    return [key, buildSettingRow(key, value, defaultValue)] as [string, ProfileSetting];
                })
            )
        );
    }
    $: rows = buildRows(revision, activity);
    $: changedCount = Object.values(rows).filter((row) => row.changed).length;
    $: sectionRows = sections.map((section) => ({ ...section, rows: section.keys.map((key) => rows[key]) }));

    // the first section that has something changed is open, else the first
    let openId = sections.find((section) => section.keys.some((key) => buildRows()[key].changed))?.id ?? sections[0]?.id;
    let root: NativeViewElementNode<View>;
    // a popover does not lay its content out again by itself when something changes size (a section that opens, a longer chip): asked for
    async function relayout() {
        await tick();
        relayoutPopover(root?.nativeView);
    }
    function toggleSection(id: string) {
        openId = openId === id ? null : id;
        relayout();
    }

    // The body scrolls under the fixed header. A popover keeps the size it opened with, so the body is as high as the tallest section makes it
    // (up to what the screen leaves): the other sections leave some air at the bottom.
    const sectionHeights = sections.map((section) => section.keys.reduce((sum, key) => sum + (settingScale(key) ? ROW_HEIGHT : SWITCH_ROW), 0));
    const contentHeight = SECTION * sections.length + Math.max(...sectionHeights);
    const bodyHeight = Math.min(contentHeight, screenHeightDips * 0.7 - HEADER - (activities ? ACTIVITIES : 0));

    function change(key: string, value: number | boolean | null) {
        setValue(key, value);
        revision++;
        relayout();
    }
    function resetAll() {
        onResetAll();
        revision++;
        relayout();
    }
    function chooseActivity(value: string | number) {
        // the chosen one is this popover's prop: the planner keeps its own copy
        activity = String(value);
        onActivity?.(activity);
        revision++;
        relayout();
    }
    function sectionSummary(section: { keys: string[]; rows: ProfileSetting[] }) {
        const changed = section.rows.filter((row) => row.changed).length;
        return { changed, text: changed ? `${changed} ${l('ps_changed')}` : `${section.keys.length} ${l('ps_settings')}` };
    }
</script>

<gesturerootview bind:this={root} columns="auto" ios:iosIgnoreSafeArea={true} rows="auto">
    <stacklayout class="ui-menu" width={MENU_WIDTH_ITEM}>
        <gridlayout class="ui-pmenu-header" columns="auto,*,auto">
            <label class="ui-menu-tile" fontFamily={$fonts.ph} text={icon} verticalAlignment="middle" />
            <stacklayout col={1} verticalAlignment="middle">
                <label class="ui-menu-title" lineBreak="end" maxLines={1} text={title} />
                <label class={changedCount ? 'ui-menu-subtitle changed' : 'ui-menu-subtitle'} text={changedCount ? `${changedCount} ${l('ps_changed')}` : l('ps_default_settings')} />
            </stacklayout>
            <!-- only when something changed: there is nothing to reset otherwise -->
            <label class="ui-pmenu-reset" col={2} verticalAlignment="middle" visibility={changedCount ? 'visible' : 'collapse'} on:tap={resetAll}>
                <span fontFamily={$fonts.ph} text="ph-arrow-counter-clockwise " />
                <span text={lc('ps_reset_all')} />
            </label>
        </gridlayout>
        {#if activities}
            <gridlayout class="ui-pmenu-activities">
                <ChoiceBar card={false} onChange={chooseActivity} options={activities} value={activity} />
            </gridlayout>
        {/if}
        <scrollview height={bodyHeight}>
            <stacklayout>
                {#each sectionRows as section (section.id)}
                    <gridlayout class="ui-menu-hairline" />
                    <gridlayout class={section.id === openId ? 'ui-pmenu-section open' : 'ui-pmenu-section'} columns="auto,*,auto,auto" on:tap={() => toggleSection(section.id)}>
                        <label class="ui-pmenu-section-icon" fontFamily={$fonts.ph} text={section.icon} verticalAlignment="middle" />
                        <label class="ui-pmenu-section-title" col={1} text={lc(`ps_section_${section.id}`)} verticalAlignment="middle" />
                        <label class={sectionSummary(section).changed ? 'ui-pmenu-section-count changed' : 'ui-pmenu-section-count'} col={2} text={sectionSummary(section).text} verticalAlignment="middle" />
                        <label class="ui-pmenu-section-caret" col={3} fontFamily={$fonts.ph} text={section.id === openId ? 'ph-caret-up' : 'ph-caret-down'} verticalAlignment="middle" />
                    </gridlayout>
                    <!-- built once and collapsed: rows that come and go inside a native stack are not laid out again in a popover -->
                    <stacklayout visibility={section.id === openId ? 'visible' : 'collapse'}>
                        {#each section.keys as key, index (key)}
                            {@const row = section.rows[index]}
                            {@const captions = settingCaptions(key)}
                            {#if row.kind === 'switch'}
                                <SettingRow
                                    compact
                                    changed={row.changed}
                                    checked={!!row.value}
                                    description={lc(`ps_hint_${key}`)}
                                    title={lc(`ps_title_${key}`)}
                                    onInfo={onInfo ? () => onInfo(key) : null}
                                    onReset={() => change(key, null)}
                                    onSwitch={(checked) => change(key, checked)} />
                            {:else}
                                <SettingRow
                                    compact
                                    captionLeft={captions.literal ? captions.left : lc(`ps_${captions.left}`)}
                                    captionRight={captions.literal ? captions.right : lc(`ps_${captions.right}`)}
                                    changed={row.changed}
                                    defaultPosition={row.defaultPosition}
                                    slider={row.slider}
                                    title={lc(`ps_title_${key}`)}
                                    valueText={row.valueText}
                                    onInfo={onInfo ? () => onInfo(key) : null}
                                    onReset={() => change(key, null)}
                                    onSlide={(sliderValue) => change(key, fromSliderValue(key, sliderValue))} />
                            {/if}
                        {/each}
                    </stacklayout>
                {/each}
            </stacklayout>
        </scrollview>
    </stacklayout>
</gesturerootview>
