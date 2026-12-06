import { fileURLToPath } from 'node:url'
import { Integration } from './lib/admin/routes.js'
import { holdPushAuthorization } from './lib/admin/permission.js'

export default {
  options: { csrfExceptions: ['/veratag/v1/push-api/receive'] },
  icons: { 'veratag-mark': '~veratag-apostrophecms-module/ui/apos/components/VeratagMark.vue' },
  async init(self) {
    self.veratag = new Integration(
      self.apos.db,
      self.apos.dbClient,
      fileURLToPath(new URL('.', import.meta.url)),
    )
    self.apos.adminBar.add('veratag', 'vera[tag]', 'admin', {
      contextUtility: true,
      icon: 'veratag-mark',
      tooltip: 'Open vera[tag]',
    })
    self.apos.template.append('head', 'veratag-apostrophecms-module:head')
    self.apos.template.append('body', 'veratag-apostrophecms-module:body')
  },
  handlers(self) {
    return {
      // The schema needs the real database, which is only certain once Apostrophe has migrated it.
      '@apostrophecms/migration:after': {
        async veratagSchema() {
          await self.veratag.migrate()
        },
      },
    }
  },
  middleware(self) {
    return {
      veratagPushAuthorization: {
        before: '@apostrophecms/express',
        middleware(req, res, next) {
          holdPushAuthorization(req)
          return next()
        },
      },
    }
  },
  routes(self) {
    return self.veratag.routes()
  },
  components(self) {
    return {
      async head(req) {
        return self.veratag.frontend(req)
      },
      async body(req) {
        return self.veratag.frontend(req)
      },
    }
  },
  tasks(self) {
    return {
      migrate: {
        usage: 'Create and validate module collections and indexes.',
        async task() {
          await self.veratag.migrate()
          console.log('vera[tag] schema version 1 ready')
        },
      },
      'sync-due': {
        usage: 'Run due synchronization.',
        async task() {
          if (!(await self.veratag.syncDue(true)))
            throw Error('vera[tag] sync-due: an operation failed')
          console.log('vera[tag] sync-due: complete')
        },
      },
    }
  },
}
