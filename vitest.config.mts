import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
    resolve: {
        alias: [
            // these have no entry file a bare import can resolve to (platform-only files, or a wrong "main"), so they cannot even be mocked without it
            { find: /^~\/(utils\/ui|utils\/utils)$/, replacement: fromRoot('./app/$1/index.common.ts') },
            { find: /^@akylas\/nativescript-app-utils$/, replacement: fromRoot('./node_modules/@akylas/nativescript-app-utils/index.ios.js') },
            { find: /^@nativescript-community\/css-theme$/, replacement: fromRoot('./node_modules/@nativescript-community/css-theme/index.js') },
            // platform-split module with no `.ts`: tests mock it, the alias only lets the import resolve
            { find: '~/utils/cameraFov', replacement: fromRoot('./app/utils/cameraFov.android.ts') },
            { find: '~/utils/screen', replacement: fromRoot('./app/utils/screen.android.ts') },
            { find: '~', replacement: fromRoot('./app') },
            { find: '@shared', replacement: fromRoot('./tools/app') },
            { find: 'kiss-orm', replacement: fromRoot('./node_modules/@akylas/kiss-orm') }
        ]
    },
    test: {
        environment: 'node',
        include: ['app/**/*.test.ts', 'tools/app/**/*.test.ts']
    }
});
