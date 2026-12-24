<script context="module" lang="ts">
    import { osmIcons } from '~/helpers/formatter';
    import { fonts } from '~/variables';

    const materialIcons = require('~/material_icons.json');
    interface Icon {
        fontFamily: string;
        icon: string;
        name: string;
    }

    const ICON_SIZE = 50;
    let icons: Icon[];
</script>

<script lang="ts">
    // The icons an item can take on the map, from the OSM font and the Material one, in a popover under the tile that opened it. The filter is on their names.
    import { CollectionView } from '@nativescript-community/ui-collectionview';
    import { closePopover } from '@nativescript-community/ui-popover/svelte';
    import { debounce } from '@nativescript/core/utils';
    import { Template } from '@nativescript-community/svelte-native/components';
    import { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { lc } from '~/helpers/locale';
    import SearchField from '~/components/ui/SearchField.svelte';

    if (!icons) {
        icons = Object.keys(osmIcons)
            .map((name) => ({ fontFamily: 'osm', icon: osmIcons[name], name }))
            .concat(Object.keys(materialIcons).map((name) => ({ fontFamily: $fonts.mdiData, icon: materialIcons[name], name })))
            .sort((first, second) => (first.name > second.name ? 1 : second.name > first.name ? -1 : 0));
    }
    export let elevation = 0;
    export let margin = 0;
    let collectionView: NativeViewElementNode<CollectionView>;

    let filteredIcons: Icon[] = icons;
    const filterIcons = debounce((filter: string) => {
        filteredIcons = filter ? icons.filter((icon) => icon.name.indexOf(filter) !== -1) : icons;
    }, 500);
</script>

<gesturerootview>
    <gridlayout class="item-icon-chooser" {elevation} {margin} rows="auto,250">
        <SearchField hint={lc('search')} margin="10" onChange={filterIcons} />
        <collectionview bind:this={collectionView} colWidth={ICON_SIZE} itemIdGenerator={(item, index) => index} items={filteredIcons} row={1} rowHeight={ICON_SIZE}>
            <Template let:item>
                <gridlayout padding={2}>
                    <label class="item-icon-cell" fontFamily={item.fontFamily} text={item.icon} on:tap={() => closePopover(item)} />
                </gridlayout>
            </Template>
        </collectionview>
    </gridlayout>
</gesturerootview>
