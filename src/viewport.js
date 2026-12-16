// Safari can change the visible area without resizing the layout viewport.
// The 3D camera, overlay canvas and HTML all use the same logical rectangle.
export const view = { width: innerWidth, height: innerHeight, scale: 1 }

export function measureView() {
  const vv = window.visualViewport
  const scale = vv?.scale || 1
  const w = Math.round(vv?.width ? vv.width * scale : innerWidth)
  const h = Math.round(vv?.height ? vv.height * scale : innerHeight)
  if (w < 1 || h < 1) return false
  const changed = w !== view.width || h !== view.height
  Object.assign(view, { width: w, height: h, scale })
  const style = document.documentElement.style
  style.setProperty('--view-width', w + 'px')
  style.setProperty('--view-height', h + 'px')
  style.setProperty('--view-x', (vv?.pageLeft || 0) + 'px')
  style.setProperty('--view-y', (vv?.pageTop || 0) + 'px')
  style.setProperty('--view-fit', 1 / scale)
  return changed
}

export function watchView(onResize) {
  let queued = false,
    ratio = devicePixelRatio
  function update() {
    if (queued) return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      if (measureView() || ratio !== devicePixelRatio) {
        ratio = devicePixelRatio
        onResize()
      }
    })
  }
  for (const e of ['resize', 'pageshow', 'orientationchange']) window.addEventListener(e, update)
  for (const e of ['fullscreenchange', 'visibilitychange']) document.addEventListener(e, update)
  for (const e of ['resize', 'scroll']) window.visualViewport?.addEventListener(e, update)
}
