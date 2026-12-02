import { Cause, Effect, Exit, Layer, ManagedRuntime } from 'effect'
import { makeNotionConnection, NotionConnection } from '../src/main/notion-connection'

async function checkDenial() {
    const runtime = ManagedRuntime.make(
        Layer.scoped(
            NotionConnection,
            makeNotionConnection(
                {
                    vault: { get: () => '', set: () => {} },
                    origin: 'https://auth.example.com',
                    fetcher: async () => new Response('{}'),
                    recovery: { get: () => undefined, set: () => {}, clear: () => {} }
                },
                { config: { settings: {} }, generation: 'fixture', setDestination: async () => {} },
                () => ({
                    prepareJournal: () => Effect.fail(new Error('Unexpected setup')),
                    destinationIcon: () => Effect.succeed(undefined)
                })
            )
        )
    )
    const connection = await runtime.runPromise(NotionConnection)
    const started = new URL((await runtime.runPromise(connection.start())).url)
    const callback = new URL(
        `http://127.0.0.1:${started.searchParams.get('port')}/callback/${started.searchParams.get('nonce')}`
    )
    callback.search = new URLSearchParams({ state: 'fixture-state', error: 'access_denied' }).toString()
    await (await fetch(callback)).text()
    const failed = await runtime.runPromiseExit(connection.poll())
    if (Exit.isSuccess(failed) || !String(Cause.squash(failed.cause)).includes('declined'))
        throw new Error('Denial was not reported')
    console.log('denied')
    // The host must exit naturally, even if its caller never cancels or disposes the connection.
}

void checkDenial()
