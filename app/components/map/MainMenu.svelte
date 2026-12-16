<script context="module" lang="ts">
    import { Screen } from '@nativescript/core';
    import PanelPopover from '~/components/common/PanelPopover.svelte';
    import type { MainMenuRow } from '~/components/map/mainMenuState';
    import Button from '~/components/ui/Button.svelte';
    import QuickToggles from '~/components/ui/QuickToggles.svelte';
    import Row from '~/components/ui/Row.svelte';
    import Section from '~/components/ui/Section.svelte';
    import { rowPosition } from '~/components/ui/classes';
    import { lc } from '~/helpers/locale';
    import { isEInk } from '~/helpers/theme';
</script>

<script lang="ts">
    // MAP-AND-NAVIGATION "Main menu": quick switches, tools, one short list, then Settings and Gestures.
    // What an entry does stays with the caller: a tap on a tool or a row reports it to `onSelect` and closes the menu, a switch to `onToggle` and the menu stays.
    export let toggles: { id: string; icon: string; title: string; selected: boolean }[];
    export let tools: { id: string; icon?: string; title: string }[];
    export let rows: MainMenuRow[];
    export let onToggle: (toggle: { id: string; selected: boolean }) => void;
    export let onSelect: (item: { id: string }) => void;
    export let onLongPress: (item: { id: string }) => void;

    // a phone held sideways is too short for the whole menu: it scrolls there, and sizes itself to its content elsewhere
    const availableHeight = Screen.mainScreen.heightDIPs - 100;
    const scrollHeight = availableHeight < 480 ? availableHeight : 'auto';

    // a switch applies at once and the menu stays open: it shows its own state from then on
    let selection: Record<string, boolean> = {};
    $: switches = toggles.map(({ icon, id, selected, title }) => {
        const on = selection[id] ?? selected;
        return {
            id,
            icon,
            title,
            on,
            onToggle: () => {
                selection = { ...selection, [id]: !on };
                onToggle({ id, selected: !on });
            }
        };
    });
    $: toolTiles = tools.map(({ icon, id, title }) => ({ id, icon: icon ?? '', title, on: false, onToggle: () => onSelect({ id }) }));
</script>

<PanelPopover columns="auto" borderRadius={isEInk ? 14 : 28} padding="0">
    <scrollview height={scrollHeight}>
        <stacklayout class="main-menu" width="292">
            <label class="main-menu-label" text={lc('menu_quick_switches')} />
            <QuickToggles class="main-menu-switches" toggles={switches} />
            <label class="main-menu-label next" text={lc('menu_tools')} />
            <QuickToggles class="main-menu-tools" fixedColumns={4} toggles={toolTiles} />
            {#if rows.length}
                <Section class="main-menu-list">
                    {#each rows as row, index (row.id)}
                        <Row icon={row.icon} position={rowPosition(index, rows.length)} title={row.title} on:tap={() => onSelect({ id: row.id })} on:longPress={() => onLongPress({ id: row.id })}>
                            {#if row.checked !== undefined}
                                <switch checked={row.checked} isUserInteractionEnabled={false} verticalAlignment="center" />
                            {/if}
                        </Row>
                    {/each}
                </Section>
            {/if}
            <gridlayout class="main-menu-footer" columns="*,8,*">
                <Button
                    accessibilityValue="settingsBtn"
                    class="main-menu-footer-btn"
                    horizontalAlignment="stretch"
                    icon="ph-gear"
                    kind="tonal"
                    label={lc('settings')}
                    onTap={() => onSelect({ id: 'settings' })} />
                <Button class="main-menu-footer-btn" col={2} horizontalAlignment="stretch" icon="ph-hand-tap" kind="tonal" label={lc('menu_gestures')} onTap={() => onSelect({ id: 'gestures' })} />
            </gridlayout>
        </stacklayout>
    </scrollview>
</PanelPopover>
