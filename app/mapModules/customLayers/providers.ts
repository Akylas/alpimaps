// The tile providers of the layers module: the table of sources turned into the providers a layer is built from, and what a provider's url and
// source options become for the SDK. No state: tokens and settings come in as arguments.
import type { Provider } from '~/data/tilesources';

export function getProviderAttribution(pr) {
    return pr.attribution || (pr.urlOptions && pr.urlOptions.attribution);
}

export function templateString(str: string, data) {
    return str.replace(/{(\w*)}/g, function (m, key) {
        return data.hasOwnProperty(key) ? data[key] : m;
    });
}

export function isVectorUrl(url: string) {
    return url.indexOf('.mvt') >= 0 || url.indexOf('.pbf') >= 0;
}

/**
 * Finest imagery the peak finder asks for: a first-person camera looking down takes a camera zoom of 20+, and
 * past this the drape would bake hundreds of tiles of upsampled pixels (0.8 m per texel at z17, lat 45).
 */
const PANORAMA_IMAGERY_MAX_ZOOM = 17;

/** No overzoom targets either: the SDK asks terrain layers for tiles past the data's max zoom, each one a bake of the same pixels. */
export function panoramaProvider(provider: Provider): Provider {
    return {
        ...provider,
        cacheable: true,
        sourceOptions: { ...provider.sourceOptions, maxZoom: Math.min(provider.sourceOptions?.maxZoom ?? PANORAMA_IMAGERY_MAX_ZOOM, PANORAMA_IMAGERY_MAX_ZOOM) },
        layerOptions: { ...provider.layerOptions, maxOverzoomLevel: 0 }
    };
}

/** What replaces `{token}` in a url: the americana tiles url is only given as a host. */
export function tokenReplacement(token: string, value: string) {
    if (token === 'americanaosm' && value.indexOf('{x}') === -1) {
        return value + '/planet/{z}/{x}/{y}.mvt';
    }
    return value;
}

export function isOverlayProvider(provider: Provider) {
    if (!!provider.isOverlay || (provider.layerOptions && provider.layerOptions.opacity && provider.layerOptions.opacity < 1)) {
        return true;
    }
    return false;
}

/**
 * The provider `arg` (`name` or `name.variant`) of the table, with its variant applied and its url templated. Nothing when the url still
 * misses a variant; throws when the provider or its variant does not exist.
 */
export function buildProvider(arg: string, providers: { [k: string]: Provider }): Provider | undefined {
    const parts = arg.split('.');
    const id = arg.toLowerCase();

    const providerName = parts[0];
    const variantName = parts[1];
    let name = providerName;
    if (variantName) {
        name += ' ' + variantName;
    }

    const data = providers[providerName];
    if (!data) {
        throw new Error('No such provider (' + providerName + ')');
    }
    const provider: Provider = {
        name,
        id,
        category: data.category,
        url: data.url,
        sourceOptions: {
            minZoom: 0,
            maxZoom: 22,
            ...data.sourceOptions
        },
        attribution: data.attribution,
        tokenKey: data.tokenKey,
        urlOptions: data.urlOptions,
        layerOptions: data.layerOptions,
        downloadable: data.downloadable,
        devHidden: data.devHidden,
        cacheable: data.cacheable
    };

    if (data.legend) {
        provider.legend = templateString(data.legend, provider.urlOptions);
    }
    // if (data.cacheable !== undefined) {
    // provider.cacheable = data.cacheable || !PRODUCTION;
    // } else {
    //     provider.cacheable = !PRODUCTION;
    // }
    if (data.hillshade === true) {
        provider.hillshade = true;
        provider.terrarium = data.terrarium;
    }
    // if (data.downloadable !== undefined) {
    //     provider.downloadable = data.downloadable || !PRODUCTION || this.devMode;
    // } else {
    //     provider.downloadable = !PRODUCTION;
    // }
    // if (data.devHidden !== undefined) {
    //     provider.devHidden = data.devHidden;
    // }

    if (variantName && 'variants' in data) {
        const variant = data.variants[variantName];
        if (!variant) {
            throw new Error('No such variant of ' + providerName + ' (' + variantName + ')');
        }
        if (typeof variant === 'string') {
            provider.urlOptions = {
                variant,
                ...provider.urlOptions
            };
        } else {
            provider.url = variant.url || provider.url;
            provider.attribution = variant.attribution || provider.attribution;
            provider.sourceOptions = { ...provider.sourceOptions, ...variant.sourceOptions };
            provider.layerOptions = { ...provider.layerOptions, ...variant.layerOptions };
            provider.urlOptions = { variant: variantName, ...provider.urlOptions, ...variant.urlOptions };
        }
        // } else if (typeof provider.url === 'function') {
        // provider.url = provider.url(parts.splice(1, parts.length - 1).join('.'));
    }
    if (!provider.url) {
        return;
    }
    // const forceHTTP = provider.options.forceHTTP;
    // if ((provider.url as string).indexOf('//') === 0) {
    //     provider.url = (forceHTTP ? 'http:' : 'https:') + provider.url;
    //     // provider.url = forceHTTP ? 'http:' : 'https:' + provider.url;
    // }
    if (provider.urlOptions) {
        provider.url = templateString(provider.url, provider.urlOptions);
        if (provider.url.indexOf('{variant}') >= 0) {
            return;
        }
    } else if (provider.url.indexOf('{variant}') >= 0) {
        return;
    }
    const attributionReplacer = function (attr) {
        if (!attr || attr.indexOf('{attribution.') === -1) {
            return attr;
        }
        return attr.replace(/\{attribution.(\w*)\}/, function (match, attributionName) {
            return attributionReplacer(getProviderAttribution(providers[attributionName]));
        });
    };
    provider.attribution = attributionReplacer(getProviderAttribution(provider));
    return provider;
}

/** The SDK's http source of a provider's url. */
export function httpSourceSpec(url: string, providerSourceOptions: Provider['sourceOptions']) {
    // spec keys must use the SDK's declared name: `HTTPHeaders`
    const { encoding, httpHeaders, subdomains, ...sourceOptions } = (providerSourceOptions ?? {}) as any;
    return {
        type: 'http' as const,
        url,
        ...sourceOptions,
        ...(httpHeaders ? { HTTPHeaders: httpHeaders } : {}),
        // the tables spell a subdomain set as 'abcd'; the SDK's property is a list
        ...(subdomains ? { subdomains: typeof subdomains === 'string' ? subdomains.split('') : subdomains } : {}),
        // DEM encoding is META DATA (`ElevationDecoder::Resolve` reads `dem_encoding`),
        // TileDataSource has no `encoding` property
        ...(encoding ? { metaData: { dem_encoding: encoding } } : {})
    };
}
