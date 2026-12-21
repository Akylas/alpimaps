import { registerMapModule } from '~/mapModules/registry';
import { importPasses } from '~/features/trains/tickets/ticketImport';
import { onPassesShared } from '~/features/trains/tickets/passInbox';
import { armDueFollows } from '~/features/trains/tickets/ticketArming';
import { ticketService } from '~/features/trains/tickets/ticketService';
import { trainFollowSupported } from '~/features/trains/trainFollowSupported';

// The passes shared to the app (or opened with it) are read by the activity as they arrive (`passInbox.ts`); once the map is there they are
// handed to the import, which shows what was found. A cold start waits for the map in the same way.
if (trainFollowSupported) {
    registerMapModule('passIntent', {
        onMapReady() {
            onPassesShared((passJsons) => importPasses(passJsons));
            armDueFollows().catch((error) => DEV_LOG && console.error('armDueFollows', error));
            ticketService.prune().catch((error) => DEV_LOG && console.error('ticketService.prune', error));
        },
        onMapDestroyed() {
            onPassesShared(undefined);
        }
    });
}
