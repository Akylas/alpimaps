declare namespace com {
    export namespace tns {
        export class NativeScriptException {
            static getStackTraceAsString(ex): string;
        }
    }
}

declare namespace akylas {
    export namespace alpi {
        export namespace maps {
            class VectorTileEventListener extends com.nativescript.massifmaps.additions.AKVectorTileEventListener {}
            class BgService extends globalAndroid.app.Service {}
            class BgServiceBinder extends globalAndroid.os.Binder {}
            class RefreshAlarmReceiver extends globalAndroid.content.BroadcastReceiver {}
            export namespace transit {
                class TrainFollowReceiver extends globalAndroid.content.BroadcastReceiver {}
                class TrainFollowStore {
                    static readonly RESULT_ADDED: number;
                    static readonly RESULT_EXISTS: number;
                    static readonly RESULT_FULL: number;
                    static getFollowsJson(context: globalAndroid.content.Context): string;
                    static getModelsJson(context: globalAndroid.content.Context): string;
                    static addFollow(context: globalAndroid.content.Context, followJson: string): number;
                    static removeFollow(context: globalAndroid.content.Context, id: string): void;
                    /** the ids of the follows whose notification the user swiped away */
                    static getHiddenNotificationsJson(context: globalAndroid.content.Context): string;
                    static setNotificationHidden(context: globalAndroid.content.Context, id: string, hidden: boolean): void;
                    static saveModel(context: globalAndroid.content.Context, id: string, modelJson: string): void;
                }
                class TrainTicketStore {
                    static getLegsJson(context: globalAndroid.content.Context): string;
                    static saveLegsJson(context: globalAndroid.content.Context, json: string): void;
                    static getShowCodes(context: globalAndroid.content.Context): boolean;
                    static setShowCodes(context: globalAndroid.content.Context, show: boolean): void;
                }
                class TicketCodes {
                    /** black on white; `null` when the code cannot be drawn */
                    static render(format: string, message: string, encoding: string, size: number): globalAndroid.graphics.Bitmap | null;
                }
                class TicketImport {
                    /** the `pass.json` texts of the passes an intent carries, as a JSON array; `null` when it is not about passes */
                    static consume(context: globalAndroid.content.Context, intent: globalAndroid.content.Intent): string | null;
                    static readPasses(context: globalAndroid.content.Context, uris: string[]): string;
                }
                class TrainFollowScheduler {
                    static readonly ACTION_ALARM: string;
                    static readonly ACTION_REFRESH: string;
                    static schedule(context: globalAndroid.content.Context, atMillis: number): void;
                    static cancel(context: globalAndroid.content.Context): void;
                }
            }
            export namespace Utils {
                class Companion {
                    static getFileNameSync(arg0: globalAndroid.content.Context, f: string): string;
                }
            }
        }
    }
}
