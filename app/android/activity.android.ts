import { AndroidActivityCallbacks, Application, Frame, Utils, setActivityCallbacks } from '@nativescript/core';
import { consumePassIntent } from '~/features/trains/tickets/passInbox';

function getThemeColor(context, colorResId) {
    const ta = context.obtainStyledAttributes([Utils.android.resources.getId(':attr/' + colorResId)]);
    const color = ta.getColor(0, 0);
    ta.recycle();
    return color;
}

const TAG = '[MainActivity]';
@NativeClass()
@JavaProxy('__PACKAGE__.MainActivity')
export class MainActivity extends androidx.appcompat.app.AppCompatActivity {
    public isNativeScriptActivity;

    private _callbacks: AndroidActivityCallbacks;

    public onCreate(savedInstanceState: android.os.Bundle): void {
        DEV_LOG && console.log(TAG, 'onCreate');
        // DynamicColors
        // akylas.alpi.maps.Utils.applyDynamicColors(this);
        // this.getWindow().setStatusBarColor(getThemeColor(this, 'colorPrimaryDark'));
        const context = Utils.android.getApplicationContext();
        Application.android.init(this.getApplication());

        const intent = this.getIntent() || context.getPackageManager().getLaunchIntentForPackage(__APP_ID__);
        // passes shared to the app (cold start): read now, while the permission on the files holds. Some bytes with no pass in them: nothing to open for
        const strayShare = consumePassIntent(this.getIntent());
        if (intent) {
            const data = this.getIntent().getStringExtra('android.intent.extra.TEXT') || this.getIntent().getStringExtra('android.intent.extra.PROCESS_TEXT');
            if (data) {
                intent.setData(android.net.Uri.parse(data));
                DEV_LOG && console.log('PROCESS_TEXT', intent.getAction(), data);
            }
        }
        // set here: the JS constructor may not run when Android creates the activity
        this.isNativeScriptActivity = true;
        if (!this._callbacks) {
            setActivityCallbacks(this);
        }

        this._callbacks.onCreate(this, savedInstanceState, this.getIntent(), super.onCreate);
        //@ts-ignore
        androidx.core.splashscreen.SplashScreen.installSplashScreen(this);

        // DynamicColors
        // com.google.android.material.color.DynamicColors.applyIfAvailable(this);
        // this.getWindow().setStatusBarColor(getThemeColor(this, 'colorPrimaryDark'));
        if (strayShare) {
            this.finish();
        }
    }

    public onNewIntent(intent: android.content.Intent): void {
        // passes shared to the app (warm start); a file with no pass in it only gets a short message
        consumePassIntent(intent);
        // shared text of an app already running: handled as in onCreate
        const sharedText = intent.getStringExtra('android.intent.extra.TEXT');
        if (sharedText) {
            intent.setData(android.net.Uri.parse(sharedText));
        }
        this._callbacks.onNewIntent(this, intent, super.setIntent, super.onNewIntent);
    }

    public onSaveInstanceState(outState: android.os.Bundle): void {
        this._callbacks.onSaveInstanceState(this, outState, super.onSaveInstanceState);
    }

    public onStart(): void {
        DEV_LOG && console.log(TAG, 'onStart');
        this._callbacks.onStart(this, super.onStart);
        // akylas.alpi.maps.Utils.applyDynamicColors(this);
        Application.notify({ eventName: 'activity_started' });
    }

    public onStop(): void {
        DEV_LOG && console.log(TAG, 'onStop');
        this._callbacks.onStop(this, super.onStop);
    }

    public onDestroy(): void {
        DEV_LOG && console.log(TAG, 'onDestroy');
        this._callbacks.onDestroy(this, super.onDestroy);
    }

    public onPostResume(): void {
        this._callbacks.onPostResume(this, super.onPostResume);
    }

    public onBackPressed(): void {
        this._callbacks.onBackPressed(this, super.onBackPressed);
    }

    public onRequestPermissionsResult(requestCode: number, permissions: string[], grantResults: number[]): void {
        this._callbacks.onRequestPermissionsResult(this, requestCode, permissions, grantResults, undefined /*TODO: Enable if needed*/);
    }

    public onActivityResult(requestCode: number, resultCode: number, data: android.content.Intent): void {
        this._callbacks.onActivityResult(this, requestCode, resultCode, data, super.onActivityResult);
    }
}
