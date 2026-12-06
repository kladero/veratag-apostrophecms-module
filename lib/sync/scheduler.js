export async function runDue(store, pull, renderers, heartbeat) {
    const owner = await store.claim();
    if (owner === null)
        return true;
    try {
        if (heartbeat)
            await store.mutate(owner, async (state) => {
                state.jobHeartbeat = Date.now();
            });
        const state = await store.state();
        // A site that was never connected has nothing to synchronize.
        let connectable = state.apiKey !== null;
        if (!connectable)
            return true;
        let ok = true;
        if (state.nextPullAt <= Date.now())
            ok = (await pull.run(owner)).ok;
        if ((await store.state()).nextRenderAt <= Date.now()) {
            await renderers.reconcile(owner);
            ok = (await renderers.status()).ok && ok;
        }
        return ok;
    }
    finally {
        await store.release(owner);
    }
}
