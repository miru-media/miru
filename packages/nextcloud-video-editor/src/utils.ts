import { showError } from '@nextcloud/dialogs'
import { getLoggerBuilder } from '@nextcloud/logger'

export const logger = getLoggerBuilder().setApp('mail').detectUser().build()

export const onError = (error: unknown) => {
  if (error == null) return

  let message: string | undefined | null

  if (typeof error === 'string') message = error
  else if (typeof error === 'object') {
    if ('message' in error) message = String(error.message)
    else if ('statusText' in error) message = String(error.statusText)
  }

  if (message) showError(message)

  logger.error(error as any)
}

export const getBasename = (path: string) => path.slice(path.lastIndexOf('/') + 1)
