import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, useParams } from 'react-router-dom'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import Home from './pages/Home'
import Apps from './pages/Apps'
import Experience from './pages/Experience'
import Resume from './pages/Resume'
import WorkSamples from './pages/WorkSamples'
import AppFrame from './components/AppFrame'
import { SiteAuthProvider } from './auth/SiteAuth'

// Private inbox dashboard (owner only), loaded on demand so the rest of the site stays light.
const InboxPage = lazy(() => import('./inbox/InboxPage'))

// A bowling session shared by private link (/bowling/#<token>). Unlisted: nothing on the site links
// here, and it has no navbar or footer.
const BowlingPage = lazy(() => import('./bowling/BowlingPage'))

// Reads :slug from the URL and passes it to AppFrame
function AppFramePage() {
  const { slug } = useParams()
  return <AppFrame appId={slug} />
}

function Site() {
  return (
    <div className="app">
      <Navbar />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/apps" element={<Apps />} />
          {/* A native page, not an iframe: matched ahead of /apps/:slug */}
          <Route path="/apps/inbox" element={
            <Suspense fallback={<div className="appframe-loading"><div className="appframe-spinner" /><span>Loading Inbox…</span></div>}>
              <InboxPage />
            </Suspense>
          } />
          {/* /apps/gallery-wall → full-viewport iframe of the app */}
          <Route path="/apps/:slug" element={<AppFramePage />} />
          <Route path="/work-samples" element={<WorkSamples />} />
          {/* /work-samples/<slug> → full-viewport iframe of the client demo */}
          <Route path="/work-samples/:slug" element={<AppFramePage />} />
          <Route path="/experience" element={<Experience />} />
          <Route path="/resume" element={<Resume />} />
        </Routes>
      </main>
      <Footer />
    </div>
  )
}

export default function App() {
  return (
    <SiteAuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/bowling" element={<Suspense fallback={null}><BowlingPage /></Suspense>} />
          <Route path="*" element={<Site />} />
        </Routes>
      </BrowserRouter>
    </SiteAuthProvider>
  )
}
