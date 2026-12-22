import { confirm } from '@nativescript-community/ui-dialogs';
import { TextField } from '@nativescript-community/ui-textfield';
import { TextView } from '@nativescript-community/ui-textview';
import { ScrollView, StackLayout } from '@nativescript/core';
import { Sentry } from '@shared/utils/sentry';
import { l, lc } from '~/helpers/locale';
import { showSnack } from '~/utils/ui';
import { createView, openLink } from '~/utils/ui/index.common';

/** a form sent to sentry, or the issues of the repo when sentry is off */
export async function sendFeedback() {
    if (SENTRY_ENABLED) {
        const view = createView(ScrollView);
        const stackLayout = createView(StackLayout, {
            padding: 10
        });
        const commentsTF = createView(TextView, {
            hint: lc('comments'),
            variant: 'outline',
            height: 150,
            returnKeyType: 'done'
        });
        const emailTF = createView(TextField, {
            hint: lc('email'),
            variant: 'outline',
            autocapitalizationType: 'none',
            autocorrect: false,
            keyboardType: 'email',
            returnKeyType: 'next'
        });
        const nameTF = createView(TextField, {
            hint: lc('name'),
            variant: 'outline',
            returnKeyType: 'next'
        });
        stackLayout.addChild(nameTF);
        stackLayout.addChild(emailTF);
        stackLayout.addChild(commentsTF);
        view.content = stackLayout;
        const result = await confirm({
            title: lc('send_feedback'),
            okButtonText: l('send'),
            cancelButtonText: l('cancel'),
            view
        });
        if (result && nameTF.text?.length && commentsTF.text?.length) {
            const eventId = Sentry.captureMessage('User Feedback');

            Sentry.captureUserFeedback({
                event_id: eventId,
                name: nameTF.text,
                email: emailTF.text,
                comments: commentsTF.text
            });
            Sentry.flush();
            showSnack({ message: l('feedback_sent') });
        }
    } else {
        openLink(GIT_URL + '/issues');
    }
}
