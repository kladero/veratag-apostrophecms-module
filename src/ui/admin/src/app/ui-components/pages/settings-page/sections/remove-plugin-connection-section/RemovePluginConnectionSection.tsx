import { uiText } from '../../../../../config/uiText'
import { useState } from 'react'
import { dialogService } from '../../../../shared/overlays/dialog/dialogService'
import { unregisterFromChannel } from '../../../../../api/adminUiBridge'
import { Alert } from '../../../../shared/alert/Alert'
import { Button } from '../../../../shared/form/button/Button'
import { useNotifications } from '../../../../shared/notifications/notification-provider/notificationContext'

/** Long enough for the success toast to actually be visible before the
 * reload below replaces the page — the earlier bug here was reloading
 * immediately, which raced the toast off-screen before it ever rendered. */
const RELOAD_DELAY_AFTER_SUCCESS_TOAST_MS = 1500

type UnregisterWarning = {
  message: string
}

export function RemovePluginConnectionSection() {
  const [isUnregistering, setIsUnregistering] = useState(false)
  const [warning, setWarning] = useState<UnregisterWarning | null>(null)
  const { showError, showSuccess } = useNotifications()

  async function handleUnregister() {
    const confirmed = await dialogService.openDialog({
      title: uiText.RemovePluginConnectionSection_24,
      content: uiText.RemovePluginConnectionSection_26,
      confirmLabel: 'Remove connection',
      cancelLabel: 'Keep connection',
      tone: 'danger',
    })
    if (!confirmed) {
      return
    }

    setIsUnregistering(true)
    setWarning(null)

    try {
      const result = await unregisterFromChannel()
      // Local state is always reset by this point regardless of
      // backendRemovalWarning (see unregisterFromChannel's own contract), so
      // this page is stale either way and reloading is still correct. A
      // full success is a quick toast + short-delayed reload; a backend
      // warning is shown as a persistent alert with its own "Continue"
      // button instead, since that outcome is worth the user deliberately
      // acknowledging before the page disappears.
      if (result.backendRemovalWarning === null) {
        showSuccess(uiText.RemovePluginConnectionSection_49)
        window.setTimeout(() => {
          window.location.reload()
        }, RELOAD_DELAY_AFTER_SUCCESS_TOAST_MS)
      } else {
        setWarning({
          message:
            uiText.RemovePluginConnectionSection_55 +
            `${result.backendRemovalWarning} You may need to remove the channel connection manually in the vera[tag] dashboard.`,
        })
      }
    } catch (error) {
      showError(error instanceof Error ? error.message : uiText.RemovePluginConnectionSection_63)
      setIsUnregistering(false)
    }
  }

  return (
    <section className="veratag-panel veratag-panel--red">
      <div className="veratag-panel__header">
        <h2 className="veratag-panel__title">{uiText.RemovePluginConnectionSection_72}</h2>
      </div>
      <div className="veratag-panel__body">
        <p className="veratag-panel__text">
          Remove the connection between this vera[tag] {uiText.RemovePluginConnectionSection_76} and
          the vera[tag] platform. This also removes the push synchronization configuration. All
          locally stored vera[tag] data, including AI content disclosures and API keys, will be
          deleted from this {uiText.RemovePluginConnectionSection_78}
          site, and the vera[tag] {uiText.RemovePluginConnectionSection_79} will be reset to its
          initial state, as if it had just been installed.
        </p>

        <p className="veratag-panel__text veratag-panel__text--note">
          <strong>Note:</strong> Except for the push synchronization configuration, this action does
          not delete any data from the vera[tag] platform. It only removes this{' '}
          {uiText.RemovePluginConnectionSection_85} site's local connection and associated data. To
          reconnect the vera[tag] {uiText.RemovePluginConnectionSection_86}, configure a new Pull
          Synchronization API Key.
        </p>

        {warning ? (
          <Alert label="Partially removed" tone="warning">
            {warning.message}
          </Alert>
        ) : null}
        <div className="veratag-settings-actions veratag-settings-actions--end">
          {warning ? (
            <Button
              buttonText="Continue"
              color="red"
              onClick={() => {
                window.location.reload()
              }}
              variant="outlined"
            />
          ) : (
            <Button
              buttonText={
                isUnregistering ? 'Removing...' : uiText.RemovePluginConnectionSection_105
              }
              color="red"
              disabled={isUnregistering}
              onClick={() => void handleUnregister()}
              variant="outlined"
            />
          )}
        </div>
      </div>
    </section>
  )
}
