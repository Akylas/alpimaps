import '@nativescript/core/globals';
import { File } from '@nativescript/core';
import { BaseWorker, WorkerEvent } from '@akylas/nativescript-app-utils/worker/BaseWorker';
import { transitLineFeatures } from '~/features/trains/transitLinesData';

const context: Worker = self as any;

class TransitLinesWorker extends BaseWorker {
    receivedMessage(event: WorkerEvent) {
        const { id, messageData, type } = event.data;
        try {
            switch (type) {
                case 'getTransitLines': {
                    const file = File.fromPath(messageData.path);
                    let segments: string;
                    try {
                        segments = file.readTextSync();
                    } finally {
                        file.removeSync();
                    }
                    (global as any).postMessage({ id, type, messageData: JSON.stringify(transitLineFeatures(JSON.parse(segments), messageData.areaKey, messageData.area)) });
                    break;
                }
            }
        } catch (error) {
            (global as any).postMessage({ id, type, error: JSON.stringify({ message: error.toString(), stack: error.stack, stackTrace: error.stackTrace }) });
        }
    }
}
const worker = new TransitLinesWorker(context);
