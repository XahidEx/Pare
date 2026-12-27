import { useEffect, type ReactNode } from 'react'
import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import { getPublicSiteStatusFn } from '@/server/functions'
import appCss from '@/styles/app.css?url'

const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem('pare-theme')==='dark'){document.documentElement.classList.add('dark');}}catch(e){}})();`

const SITE_TITLE = 'Pare — Self-hosted subscription ledger'
const SITE_DESCRIPTION =
  'Track recurring bills, log price increases automatically, and plan ahead for annual renewals in a single SQLite container without linking a bank account.'

export const Route = createRootRoute({
  loader: async () => {
    try {
      const status = await getPublicSiteStatusFn()
      return { appOrigin: status.appOrigin }
    } catch {
      return { appOrigin: '' }
    }
  },
  head: ({ loaderData }) => {
    const origin = loaderData?.appOrigin?.replace(/\/+$/, '') || ''
    const ogImage = origin ? `${origin}/og.png` : '/og.png'

    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { title: SITE_TITLE },
        { name: 'description', content: SITE_DESCRIPTION },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'Pare' },
        { property: 'og:title', content: SITE_TITLE },
        { property: 'og:description', content: SITE_DESCRIPTION },
        { property: 'og:image', content: ogImage },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:image:alt', content: 'Pare self-hosted subscription ledger preview' },
        ...(origin ? [{ property: 'og:url', content: origin }] : []),
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: SITE_TITLE },
        { name: 'twitter:description', content: SITE_DESCRIPTION },
        { name: 'twitter:image', content: ogImage },
        { name: 'theme-color', content: '#1f5c45' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
        { name: 'apple-mobile-web-app-title', content: 'Pare' },
        { name: 'mobile-web-app-capable', content: 'yes' },
      ],
      links: [
        { rel: 'stylesheet', href: appCss },
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'icon', type: 'image/svg+xml', href: '/icons/icon.svg' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/icons/apple-touch-icon.png' },
      ],
    }
  },
  component: RootComponent,
})

function RootComponent() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
    // Register offline-first service worker in production builds
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Non-fatal in insecure non-localhost origins
    })
  }, [])

  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
