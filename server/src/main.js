import Vue from 'vue'
import Clipboard from 'v-clipboard'

import 'normalize.css/normalize.css' // a modern alternative to CSS resets

import Element from 'element-ui'
import './styles/element-variables.scss'

import '@/styles/index.scss' // global css
import '@/styles/vb-theme.scss' // Virtual Browser 2.4 style overrides
import '@/styles/vb-workbench.scss' // 3.x workbench layout

import App from './App'
import store from './store'
import router from './router'

import i18n from './lang' // internationalization
import './icons' // icon
import './permission' // permission control
import './utils/error-log' // error log

import * as filters from './filters' // global filters
import { handleOAuthCallback, initAutoBackup, ensureMigrationSnapshot } from '@/utils/backup'

Vue.use(Clipboard)
Vue.use(Element, {
  size: localStorage.getItem('size') || 'mini', // set element-ui default size
  i18n: (key, value) => i18n.t(key, value)
})

// register global utility filters
Object.keys(filters).forEach(key => {
  Vue.filter(key, filters[key])
})

Vue.config.productionTip = false

// Preserve a copy of existing upstream data on the first launch of VB.
ensureMigrationSnapshot()
// Finish OneDrive OAuth redirect (if returning from Microsoft login) and
// schedule optional automatic cloud backups. Entirely local/self-configured.
handleOAuthCallback().catch(err => {
  console.error('OAuth callback failed:', err)
})
initAutoBackup()

new Vue({
  el: '#app',
  router,
  store,
  i18n,
  render: h => h(App)
})
