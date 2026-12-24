<script lang="ts">
    import { AccessibilityRole } from '@nativescript/core';
    import { fonts } from '~/variables';

    export let title: string;
    /** a tap on the donate row, or on one of the sponsor logos */
    export let onSponsor: (type?: 'librepay' | 'patreon') => void;
    /** six quick taps on the version */
    export let onDevMode: () => void;

    const version = __APP_VERSION__ + ' Build ' + __APP_BUILD_NUMBER__;

    let nbDevModeTap = 0;
    let devModeClearTimer;
    function onTouch(event) {
        if (event.action !== 'down') {
            return;
        }
        nbDevModeTap += 1;
        if (devModeClearTimer) {
            clearTimeout(devModeClearTimer);
        }
        if (nbDevModeTap === 6) {
            nbDevModeTap = 0;
            onDevMode();
            return;
        }
        devModeClearTimer = setTimeout(() => {
            devModeClearTimer = null;
            nbDevModeTap = 0;
        }, 500);
    }
</script>

<gridlayout rows="auto,auto">
    <gridlayout columns="*,auto,auto" margin="10 16 0 16">
        {#if __ANDROID__}
            <!-- the Material button, empty, and over it the heart and the words, which take no touch -->
            <mdbutton class="ui-donate-fill" accessibilityLabel={title} variant="flat" on:tap={() => onSponsor()} />
            <stacklayout class="ui-donate-content" isUserInteractionEnabled={false} orientation="horizontal" verticalAlignment="center">
                <label class="ui-donate-heart" fontFamily={$fonts.phf} text="phf-heart" verticalAlignment="center" />
                <label class="ui-donate-text" text={title} textWrap={true} verticalAlignment="center" />
            </stacklayout>
        {:else}
            <stacklayout class="ui-donate" orientation="horizontal" verticalAlignment="center" on:tap={() => onSponsor()}>
                <label class="ui-donate-heart" fontFamily={$fonts.phf} text="phf-heart" verticalAlignment="center" />
                <label class="ui-donate-text" text={title} textWrap={true} verticalAlignment="center" />
            </stacklayout>
        {/if}
        {#if __ANDROID__}
            <image
                accessibilityLabel="Liberapay"
                accessibilityRole={AccessibilityRole.Button}
                borderRadius={6}
                col={1}
                height={40}
                margin="0 10 0 10"
                rippleColor="white"
                src="~/assets/images/librepay.png"
                verticalAlignment="center"
                on:tap={() => onSponsor('librepay')}
            />
            <image
                accessibilityLabel="Patreon"
                accessibilityRole={AccessibilityRole.Button}
                borderRadius={6}
                col={2}
                height={40}
                rippleColor="#f96754"
                src="~/assets/images/patreon.png"
                on:tap={() => onSponsor('patreon')}
            />
        {/if}
    </gridlayout>

    <gridlayout marginTop={20} paddingLeft={16} paddingRight={16} row={1} rows="auto,auto" verticalAlignment="center">
        <image borderRadius={25} col={1} height={50} horizontalAlignment="center" src="res://icon" width={50} />
        <label fontSize={13} horizontalAlignment="center" marginTop={4} row={1} text={version} on:touch={onTouch} />
    </gridlayout>
</gridlayout>
