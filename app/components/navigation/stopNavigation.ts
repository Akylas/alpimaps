import { lc } from '@nativescript-community/l';
import { confirm } from '@nativescript-community/ui-dialogs';
import { showError } from '@shared/utils/showError';
import { navigationService } from '~/services/NavigationService';

/** Ending a navigation by accident on a bumpy track loses the way: it is always confirmed. */
export async function confirmStopNavigation() {
    try {
        const result = await confirm({ title: lc('stop_navigation'), okButtonText: lc('stop_navigation'), cancelButtonText: lc('cancel') });
        if (result) {
            await navigationService.stop();
        }
    } catch (error) {
        showError(error);
    }
}
