import { isPermResultAuthorized, request } from '@nativescript-community/perms';
import { SDK_VERSION } from '@nativescript-community/sentry';
import { openFilePicker, saveFile } from '@nativescript-community/ui-document-picker';
import { ApplicationSettings, File } from '@nativescript/core';
import dayjs from 'dayjs';
import { lc } from '~/helpers/locale';
import { confirmRestartApp, hideLoading, showLoading } from '~/utils/ui/index.common';

export async function exportSettings() {
    if (__ANDROID__ && SDK_VERSION < 29) {
        const permRes = await request('storage');
        if (!isPermResultAuthorized(permRes)) {
            throw new Error(lc('missing_storage_perm_settings'));
        }
    }
    const jsonStr = ApplicationSettings.getAllJSON();
    DEV_LOG && console.log('export_settings', jsonStr);
    if (jsonStr) {
        await saveFile({
            name: `${__APP_ID__}_settings_${dayjs().format('YYYY-MM-DD')}.json`,
            data: jsonStr
        });
    }
}

export async function importSettings() {
    const result = await openFilePicker({
        extensions: ['json'],

        multipleSelection: false,
        pickerMode: 0,
        forceSAF: true
    });
    const filePath = result.files[0];
    DEV_LOG && console.log('import_settings from file picker', filePath, File.exists(filePath));
    if (filePath && File.exists(filePath)) {
        showLoading();
        const text = await File.fromPath(filePath).readText();
        DEV_LOG && console.log('import_settings', text);
        const json = JSON.parse(text);
        const nativePref = ApplicationSettings.getNative();
        if (__ANDROID__) {
            const editor = (nativePref as android.content.SharedPreferences).edit();
            editor.clear();
            Object.keys(json).forEach((k) => {
                if (k.startsWith('_')) {
                    return;
                }
                const value = json[k];
                const type = typeof value;
                switch (type) {
                    case 'boolean':
                        editor.putBoolean(k, value);
                        break;
                    case 'number':
                        editor.putLong(k, java.lang.Double.doubleToRawLongBits(double(value)));
                        break;
                    case 'string':
                        editor.putString(k, value);
                        break;
                }
            });
            editor.apply();
        } else {
            const userDefaults = nativePref as NSUserDefaults;
            const domain = NSBundle.mainBundle.bundleIdentifier;
            userDefaults.removePersistentDomainForName(domain);
            Object.keys(json).forEach((k) => {
                if (k.startsWith('_')) {
                    return;
                }
                const value = json[k];
                const type = typeof value;
                switch (type) {
                    case 'boolean':
                        userDefaults.setBoolForKey(value, k);
                        break;
                    case 'number':
                        userDefaults.setDoubleForKey(value, k);
                        break;
                    case 'string':
                        userDefaults.setObjectForKey(value, k);
                        break;
                }
            });
        }
        await hideLoading();
        confirmRestartApp();
    }
}
