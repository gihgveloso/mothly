import { useState } from 'react'
import { Icon } from './components/Icon'
import { useSession } from './data/useSession'
import { ComingSoon } from './screens/ComingSoon'
import { Me } from './screens/Me'
import { SignIn } from './screens/SignIn'
import { Today } from './screens/Today'

const TABS = ['Today', 'My week', 'Notes', 'Coaches', 'Goals', 'Me'] as const
type Tab = (typeof TABS)[number]

function Screen({ tab }: { tab: Tab }) {
  switch (tab) {
    case 'Today':
      return <Today />
    case 'My week':
      return <ComingSoon title="My week" line="Your week and month side by side, with a colour for each part of life." />
    case 'Notes':
      return <ComingSoon title="Notes" line="Shopping, home and stray ideas, each in its own list." />
    case 'Coaches':
      return <ComingSoon title="Coaches" line="Suggestions that only reach your day after you say yes." />
    case 'Goals':
      return <ComingSoon title="Goals" line="What you want this year, why, and one small step at a time." />
    case 'Me':
      return <Me />
  }
}

export function Shell() {
  const [tab, setTab] = useState<Tab>('Today')
  return (
    <div className="shell">
      <main id="screen" role="tabpanel" aria-label={tab}>
        <Screen tab={tab} />
      </main>
      <nav className="tabs" role="tablist" aria-label="Sections">
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={tab === name}
            aria-controls="screen"
            onClick={() => setTab(name)}
          >
            <Icon name={name} />
            <span>{name}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}

export function App() {
  const user = useSession()
  if (user === undefined) return <div className="shell" aria-busy="true" />
  return user ? <Shell key={user} /> : <SignIn />
}
