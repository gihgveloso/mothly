import { useState } from 'react'
import { APP_NAME } from './config'
import { Icon } from './components/Icon'
import { localDate } from './core/date'
import type { Profile } from './data/day'
import { useNow } from './data/useNow'
import { useProfile } from './data/useProfile'
import { useSession } from './data/useSession'
import { ComingSoon } from './screens/ComingSoon'
import { Me } from './screens/Me'
import { Onboarding } from './screens/Onboarding'
import { SignIn } from './screens/SignIn'
import { Today } from './screens/Today'

const TABS = ['Today', 'My week', 'Notes', 'Coaches', 'Goals', 'Me'] as const
type Tab = (typeof TABS)[number]

interface ScreenProps {
  profile: Profile
  onProfile(profile: Profile): void
}

function Screen({ tab, profile, onProfile }: ScreenProps & { tab: Tab }) {
  const now = useNow()
  switch (tab) {
    case 'Today':
      return <Today profile={profile} onProfile={onProfile} />
    case 'My week':
      return <ComingSoon title="My week" line="Your week and month side by side, with a colour for each part of life." />
    case 'Notes':
      return <ComingSoon title="Notes" line="Shopping, home and stray ideas, each in its own list." />
    case 'Coaches':
      return <ComingSoon title="Coaches" line="Suggestions that only reach your day after you say yes." />
    case 'Goals':
      return <ComingSoon title="Goals" line="What you want this year, why, and one small step at a time." />
    case 'Me':
      return <Me profile={profile} onProfile={onProfile} today={localDate(now)} />
  }
}

function Shell(props: ScreenProps) {
  const [tab, setTab] = useState<Tab>('Today')
  return (
    <div className="shell">
      <main id="screen" role="tabpanel" aria-label={tab}>
        <Screen tab={tab} {...props} />
      </main>
      <div className="rail">
      <p className="brand">
        <img src="/icon-192.png" alt="" />
        {APP_NAME}
      </p>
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
    </div>
  )
}

function Home() {
  const { profile, setProfile, failed, retry } = useProfile()
  if (profile) return <Shell profile={profile} onProfile={setProfile} />
  if (profile === null) return <Onboarding onDone={setProfile} />
  return (
    <div className="shell">
      <main aria-busy={!failed}>
        {failed && (
          <div className="stack soon">
            <h1>Your planner didn’t load</h1>
            <p>Check your connection, then try again.</p>
            <button type="button" className="primary" onClick={retry}>
              Try again
            </button>
          </div>
        )}
      </main>
    </div>
  )
}

export function App() {
  const user = useSession()
  if (user === undefined) return <div className="shell" aria-busy="true" />
  return user ? <Home key={user} /> : <SignIn />
}
