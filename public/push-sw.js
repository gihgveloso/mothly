// Part of the service worker (see vite.config.ts): what happens when a reminder arrives and when it is tapped.
self.addEventListener('push', (event) => {
  let message = {}
  try {
    message = event.data.json()
  } catch {
    // The iPhone cancels the permission of an app that receives something and shows nothing.
  }
  const { title = 'Mothly', body = 'Something in your day', tag } = message
  event.waitUntil(self.registration.showNotification(title, { body, tag, icon: '/icon-192.png' }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(([open]) => (open ? open.focus() : self.clients.openWindow('/'))),
  )
})
