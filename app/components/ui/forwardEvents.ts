// the only way to read what the parent listens to; goes with this file when the events become callback props (Svelte 5)
// eslint-disable-next-line svelte/no-svelte-internal
import { get_current_component } from 'svelte/internal';

/**
 * An action that forwards native events of its view to the parent of the component, and listens to the view only for the
 * events the parent listens to. Call it while the component initialises, `use:` the result on the root view.
 * Svelte 5 has no such need: an event is a callback prop, and no prop means no listener.
 */
export function forwardEvents(...eventNames: string[]) {
    const component = get_current_component();
    // `use:` gives the svelte-native element, not the view
    return (element: { addEventListener(name: string, handler: (event: unknown) => void): void; removeEventListener(name: string, handler: (event: unknown) => void): void }) => {
        const handlers = new Map<string, (event: unknown) => void>();
        for (const eventName of eventNames) {
            // the parent registers its `on:` right after creating the component, before the view is mounted
            if (!component.$$.callbacks[eventName]?.length) {
                continue;
            }
            const handler = (event: unknown) => component.$$.callbacks[eventName]?.slice().forEach((callback: (event: unknown) => void) => callback(event));
            handlers.set(eventName, handler);
            element.addEventListener(eventName, handler);
        }
        return {
            destroy() {
                handlers.forEach((handler, eventName) => element.removeEventListener(eventName, handler));
            }
        };
    };
}
