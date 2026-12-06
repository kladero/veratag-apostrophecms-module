export default () => {
  apos.bus.$on('admin-menu-click', (name) => {
    if (name === 'veratag') window.location.assign('/veratag/admin?screen=general')
  })
}
