import { initialState } from '../persistence/database.js';
import { DomainError } from '../core/errors.js';
export async function resetLocal(store, state, session) {
    for (const name of [
        'batches',
        'pages',
        'content',
        'configurations',
        'placements',
        'templates',
        'issues',
        'renderers',
        'renderer_status',
        'push_log',
    ])
        await store.collection(name).deleteMany({}, { session });
    const fresh = initialState(Date.now());
    Object.assign(state, fresh, {
        revision: state.revision,
        lease: state.lease,
        jobHeartbeat: state.jobHeartbeat,
    });
}
export async function unregister(store, backend, cipher, owner) {
    const state = await store.state();
    let warning = null;
    try {
        const apiKey = cipher.decrypt('apiKey', state.apiKey);
        if (apiKey) {
            const options = {
                method: 'DELETE',
                endpoint: 'push-api',
                apiKey,
            };
            backend.pushRemoval(await backend.request(options), [apiKey]);
        }
    }
    catch (error) {
        if (!(error instanceof DomainError))
            throw error;
        warning = error.message;
    }
    await store.mutate(owner, async (current, session) => resetLocal(store, current, session));
    return { ok: true, backendRemovalWarning: warning };
}
