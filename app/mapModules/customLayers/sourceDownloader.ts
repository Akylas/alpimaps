// The download of an area of a cached source: one at a time, its progress shown on the row of the source and notified to who listens.
import type { MassifSource } from '@nativescript-community/ui-massifmaps/api';
import { showError } from '@shared/utils/showError';
import type { ObservableArray } from '@nativescript/core/data/observable-array';
import type { Provider } from '~/data/tilesources';
import type { SourceItem } from '~/mapModules/CustomLayersModule';
import { getMapContext } from '~/mapModules/MapModule';

const mapContext = getMapContext();

/** Only a persistent cache can download an area, and only it declares the download events. */
export type DownloadableSource = MassifSource<'massif::PersistentCacheTileDataSource'>;

export class SourceDownloader {
    constructor(private readonly host: { customSources: ObservableArray<SourceItem>; notify(data: any): void }) {}

    currentlyDownloadind: { source: DownloadableSource; provider: Provider };

    private clearDownloadingRow(provider: Provider) {
        const itemIndex = this.host.customSources.findIndex((s) => s.provider === provider);
        if (itemIndex >= 0) {
            const item = this.host.customSources.getItem(itemIndex);
            delete item.downloading;
            delete item.downloadProgress;
            this.host.customSources.setItem(itemIndex, item);
        }
    }

    async stopDownloads() {
        if (this.currentlyDownloadind) {
            const { provider, source } = this.currentlyDownloadind;
            source.call('stopAllDownloads');
            source.off('download.started');
            source.off('download.progress');
            source.off('download.completed');
            this.host.notify({ eventName: 'datasource_download_progress', object: this.host, data: 0 });
            this.clearDownloadingRow(provider);
            this.currentlyDownloadind = null;
        }
    }

    async downloadDataSource({ maxZoom, minZoom, provider, source }: { source: DownloadableSource; provider: Provider; minZoom?: number; maxZoom?: number }) {
        try {
            if (this.currentlyDownloadind || !source) {
                return;
            }
            await new Promise<void>((resolve, reject) => {
                try {
                    this.currentlyDownloadind = { source, provider };
                    const zoom = maxZoom ?? provider.sourceOptions.maxZoom - 1;
                    const camera = mapContext.getMap().camera();
                    const bounds = camera.bounds();

                    source.on('download.started', (e) => {
                        DEV_LOG && console.log('onDownloadStarting', e.tileCount);
                        const itemIndex = this.host.customSources.findIndex((s) => s.provider === provider);
                        if (itemIndex >= 0) {
                            const item = this.host.customSources.getItem(itemIndex);
                            item.downloading = true;
                            item.downloadProgress = 0;
                            this.host.customSources.setItem(itemIndex, item);
                        }
                        this.host.notify({ eventName: 'datasource_dowload_started', object: this.host, data: { provider, source } });
                    });
                    // throttled: the SDK reports per tile, and the list only has to keep up with the eye
                    source.subscribe(
                        'download.progress',
                        (e) => {
                            const progress = e.progress;
                            this.host.notify({ eventName: 'datasource_download_progress', object: this.host, data: progress });
                            const itemIndex = this.host.customSources.findIndex((s) => s.provider === provider);
                            if (itemIndex >= 0) {
                                const item = this.host.customSources.getItem(itemIndex);
                                item.downloadProgress = progress;
                                this.host.customSources.setItem(itemIndex, item);
                            }
                        },
                        { throttle: 100 }
                    );
                    source.on('download.completed', () => {
                        DEV_LOG && console.log('onDownloadCompleted');
                        this.currentlyDownloadind = null;
                        this.clearDownloadingRow(provider);
                        this.host.notify({ eventName: 'datasource_download_progress', object: this.host, data: 0 });
                        this.host.notify({ eventName: 'datasource_dowload_finished', object: this.host, data: { provider, source } });
                        resolve();
                    });

                    DEV_LOG && console.log('startDownloadArea', provider, bounds, minZoom, maxZoom, camera.zoom(), zoom);
                    source.call('startDownloadArea', bounds, Math.round(minZoom ?? camera.zoom()), zoom, 0);
                } catch (error) {
                    reject(error);
                }
            });
        } catch (err) {
            showError(err);
        }
    }
}
