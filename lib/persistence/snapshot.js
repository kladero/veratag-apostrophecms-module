export async function publishSnapshot(store, repository, owner, snapshot) {
    return store.mutate(owner, async (state, session) => {
        const previous = await repository.load(state, session);
        return repository.save(state, session, snapshot, previous, true);
    });
}
