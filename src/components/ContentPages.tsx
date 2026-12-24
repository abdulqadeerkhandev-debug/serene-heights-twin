import {
  ArrowUpRight,
  Check,
  Clock,
  Info,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import {
  AMENITIES,
  APPROVAL_FACTS,
  CATALOGUE_PROGRAMME,
  DATA_SOURCES,
  INVESTMENT_POINTS,
  PAYMENT_PLANS,
  PROJECT,
  SPACES,
} from '../data/project'
import { asset } from '../lib/assets'
import { PublicProgressTimeline } from './SiteTab'
import { MassingIllustration } from './MassingIllustration'
import { MediaGallery } from './MediaGallery'
import { useMediaState, mediaForSlot } from '../lib/media'
import type { AppTab } from './Header'

interface ContentPageProps {
  tab: Exclude<AppTab, 'explorer'>
  onExplore: () => void
}

function ContactStrip({ onExplore }: { onExplore: () => void }) {
  return (
    <section className="contact-strip">
      <div>
        <p className="eyebrow eyebrow--gold">See it in three dimensions</p>
        <h2>Explore Serene Heights from every angle.</h2>
        <p>Open the interactive tower, select a floor and inspect the units on your screen.</p>
      </div>
      <div className="contact-strip-actions">
        <button type="button" className="btn btn--gold" onClick={onExplore}>
          Open 3D explorer
          <ArrowUpRight size={16} />
        </button>
        <a className="btn btn--ghost" href={`tel:${PROJECT.contact.corporate}`}>
          <Phone size={15} />
          {PROJECT.contact.corporate}
        </a>
        <a className="btn btn--ghost" href={`mailto:${PROJECT.contact.email}`}>
          <Mail size={15} />
          Email sales
        </a>
      </div>
    </section>
  )
}

function ProjectPage({ onExplore }: { onExplore: () => void }) {
  const mediaState = useMediaState()
  // A hero video wins when one is committed or chosen in this browser; otherwise
  // the developer's boulevard render stays as the backdrop.
  const hero = mediaForSlot('hero', mediaState)[0]
  const heroVideo = hero?.kind === 'video' ? hero : undefined

  return (
    <div className="content-inner">
      <section className={`content-hero${heroVideo ? ' content-hero--video' : ''}`}>
        {heroVideo ? (
          <video
            src={heroVideo.src}
            poster={heroVideo.poster}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            aria-label={heroVideo.title}
          />
        ) : (
          <img src={asset('/assets/home/hero-perspective.jpg')} alt="Serene Heights Lahore architectural perspective" />
        )}
        <div className="content-hero-overlay" />
        <div className="content-hero-copy">
          <p className="eyebrow eyebrow--gold">
            <MapPin size={13} /> {PROJECT.kicker}
          </p>
          <h1>A new standard of urban living.</h1>
          <p>{PROJECT.summary}</p>
          <div className="hero-tags">
            <span>Sanctioned drawings · 24 levels</span>
            <span>78 shops · 5 parking decks · 68 residences</span>
            <span>LDA approved · EPA SOPs</span>
            <span>LG grey structure complete</span>
          </div>
        </div>
      </section>

      <section className="programme-grid" aria-label="Building configuration">
        {PROJECT.programme.map((item) => (
          <div className="programme-card" key={item.label}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
          </div>
        ))}
      </section>

      <section className="content-section">
        <div className="section-intro">
          <div>
            <p className="eyebrow eyebrow--gold">Work · Live · Stay · Rise above</p>
            <h2>Inside the tower</h2>
          </div>
          <p>
            A mixed-use vertical development on Gulberg Main Boulevard, planned as a complete business and
            hospitality address rather than a single-use building.
          </p>
        </div>
        <div className="spaces-grid">
          {SPACES.map((space) => (
            <article className="space-card" key={space.id}>
              <div className="space-card-media">
                <img src={space.image} alt={space.title} loading="lazy" />
                <span className="space-card-eyebrow">{space.eyebrow}</span>
              </div>
              <div className="space-card-body">
                <h3>{space.title}</h3>
                <p>{space.text}</p>
                <ul>
                  {space.highlights.map((highlight) => (
                    <li key={highlight}>
                      <Check size={13} />
                      {highlight}
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="content-section catalogue-note">
        <div className="section-intro">
          <div>
            <p className="eyebrow eyebrow--gold">{CATALOGUE_PROGRAMME.eyebrow}</p>
            <h2>{CATALOGUE_PROGRAMME.title}</h2>
          </div>
          <p>{CATALOGUE_PROGRAMME.text}</p>
        </div>
        <div className="programme-grid">
          {CATALOGUE_PROGRAMME.rows.map((row) => (
            <div className="programme-card" key={row.label}>
              <span>{row.label}</span>
              <strong>{row.value}</strong>
            </div>
          ))}
        </div>
      </section>

      <MediaGallery />

      <PublicProgressTimeline />

      <section className="content-section data-status-section">
        <div className="data-status-copy">
          <p className="eyebrow eyebrow--gold">Build status</p>
          <h2>What is loaded — and what is still pending.</h2>
          <p>{PROJECT.dataNotice}</p>
          <div className="data-status-columns">
            <div>
              <h3>
                <Check size={15} /> Loaded from official &amp; partner sources
              </h3>
              <ul>
                <li>Sanctioned drawing set (15 sheets, levels 01–24): 78 shops and showrooms on levels 01–07, five 19,780 sq ft parking decks on levels 09–13, open halls on levels 08 and 14–17, 68 residences on levels 18–23, roof plant and helipad on level 24</li>
                <li>Unit codes, areas and dimensions transcribed from the sheets — e.g. 1801 at 43′ × 58′-10″, 2001–2006 at 2,251–3,737.5 sq ft</li>
                <li>June 2026 catalogue configuration kept alongside: LG+6 commercial, 5 parking, 5 office, 2 hotel, 2 duplex penthouses (21 levels)</li>
                <li>Services &amp; amenities: EV charging, destination-control lifts, business centre, conference halls, gym, rooftop helipad, in-house management</li>
                <li>Site-board evidence: LDA/TP/32 dated 28 Apr 2026, EPA SOPs; Architects House (architect), Niazi Design Systems (structure)</li>
              </ul>
            </div>
            <div>
              <h3>
                <Clock size={15} /> Waiting for the developer
              </h3>
              <ul>
                <li>A written reconciliation of the storey count (21 in the catalogue, 24 in the drawings, 23 in broker artwork) and delivery (48 months catalogue vs 36 months website)</li>
                <li>Net / gross areas, orientation and which floors are commercial versus office or hotel — the drawings show shops and residences only</li>
                <li>Sales inventory sheet: live status, final prices, payment plans and a price list for every unit</li>
                <li>Level 01 fit-out &amp; handover document, CRM API access and live site-camera URLs</li>
              </ul>
            </div>
          </div>
        </div>
        <div className="data-status-media data-status-media--massing">
          <MassingIllustration interactive={false} />
          <div className="data-status-media-cap">
            <span>3D massing illustration</span>
            <small>Drawn from the sanctioned 24-level set</small>
          </div>
        </div>
      </section>

      <section className="content-section sources-section">
        <div className="section-intro">
          <div>
            <p className="eyebrow eyebrow--gold">Traceable by design</p>
            <h2>Data sources</h2>
          </div>
          <p>Public claims are linked to the developer’s official website, the official June 2026 catalogue or named public sales-partner pages. Demo unit statuses are not claims.</p>
        </div>
        <div className="sources-grid">
          {DATA_SOURCES.map((source) => (
            <a key={source.href} href={source.href} target="_blank" rel="noreferrer" className="source-card">
              <span>{source.label}</span>
              <p>{source.detail}</p>
              <ArrowUpRight size={15} />
            </a>
          ))}
        </div>
      </section>

      <ContactStrip onExplore={onExplore} />
    </div>
  )
}

function AmenitiesPage({ onExplore }: { onExplore: () => void }) {
  return (
    <div className="content-inner">
      <section className="content-hero content-hero--amenities">
        <img src={asset('/assets/amenities/architecture-1.jpg')} alt="Serene Heights architecture" />
        <div className="content-hero-overlay" />
        <div className="content-hero-copy">
          <p className="eyebrow eyebrow--gold">
            <Sparkles size={13} /> Design & amenities
          </p>
          <h1>Modern by design. Iconic by presence.</h1>
          <p>
            A sleek contemporary façade of vertical elements and expansive glass, balancing transparency and
            solidity so natural light reaches every workspace.
          </p>
          <div className="hero-tags">
            <span>In-house management</span>
            <span>24/7 security</span>
            <span>5 parking floors</span>
            <span>Rooftop helipad</span>
          </div>
        </div>
      </section>

      <section className="content-section architecture-section">
        <div className="architecture-copy">
          <p className="eyebrow eyebrow--gold">Architecture</p>
          <h2>Designed to stand out without excess.</h2>
          <p>
            The architectural expression reflects clean geometry and corporate sophistication. Layered façade
            treatment adds depth from every angle, while the stone-and-glass screen gives upper floors a
            distinctive rhythm of solid panels and light slots.
          </p>
          <p>
            At street level the design enhances approachability and accessibility; upper levels project stature
            and exclusivity, reinforcing the building’s position as a premium commercial landmark.
          </p>
          <div className="architecture-media">
            <img src={asset('/assets/amenities/architecture-2.jpg')} alt="Serene Heights façade detail" loading="lazy" />
            <img src={asset('/assets/home/hero-prime.jpg')} alt="Serene Heights street presence" loading="lazy" />
          </div>
        </div>
        <aside className="management-card">
          <span className="management-icon">
            <ShieldCheck size={22} />
          </span>
          <p className="eyebrow">Management assurance</p>
          <h3>One accountable team. One consistent standard.</h3>
          <p>
            All services and facilities will be managed exclusively by in-house management, ensuring consistent
            standards, accountability and operational control. No unions or third-party operators are involved in
            day-to-day management.
          </p>
          <div className="management-stats">
            <div>
              <strong>05</strong>
              <span>Dedicated parking floors</span>
            </div>
            <div>
              <strong>24/7</strong>
              <span>Security & CCTV</span>
            </div>
            <div>
              <strong>EV</strong>
              <span>Charging provision</span>
            </div>
          </div>
        </aside>
      </section>

      <section className="content-section">
        <div className="section-intro">
          <div>
            <p className="eyebrow eyebrow--gold">Services & facilities</p>
            <h2>Everything a modern address needs.</h2>
          </div>
          <p>
            Professionally managed facilities designed to support business, hospitality and everyday convenience.
          </p>
        </div>
        <div className="amenity-grid">
          {AMENITIES.map((amenity) => (
            <article className="amenity-card" key={amenity.title}>
              <span className="amenity-icon">
                <img src={amenity.icon} alt="" />
              </span>
              <h3>{amenity.title}</h3>
              <ul>
                {amenity.items.map((item) => (
                  <li key={item}>
                    <Check size={13} />
                    {item}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <p className="source-line">
          <Info size={13} /> Amenities and architecture narrative sourced from{' '}
          <a href="https://www.sereneheightslahore.com/lahore/amenities" target="_blank" rel="noreferrer">
            sereneheightslahore.com/lahore/amenities
          </a>
          .
        </p>
      </section>

      <ContactStrip onExplore={onExplore} />
    </div>
  )
}

function InvestmentPage({ onExplore }: { onExplore: () => void }) {
  return (
    <div className="content-inner">
      <section className="content-hero">
        <img src={asset('/assets/home/hero-brand.jpg')} alt="Serene Heights Lahore" />
        <div className="content-hero-overlay" />
        <div className="content-hero-copy">
          <p className="eyebrow eyebrow--gold">
            <Sparkles size={13} /> Investment opportunities
          </p>
          <h1>Own a piece of Gulberg’s main artery.</h1>
          <p>
            An address with exceptional visibility, seamless connectivity and sustained demand — boulevard shops
            and showrooms below, private residences above, on Gulberg’s busiest artery.
          </p>
          <div className="hero-tags">
            <span>Indicative entry ~PKR 2.88 crore</span>
            <span>48-month delivery per catalogue</span>
            <span>25% down · 48 monthly instalments</span>
          </div>
        </div>
      </section>

      <section className="investment-highlights">
        <div>
          <strong>PKR 2.88cr</strong>
          <span>Indicative entry (464 sq ft shop)*</span>
        </div>
        <div>
          <strong>48 mo</strong>
          <span>Delivery per catalogue*</span>
        </div>
        <div>
          <strong>07 mins</strong>
          <span>To Central Business District</span>
        </div>
        <div>
          <strong>10 mins</strong>
          <span>To Canal Road</span>
        </div>
      </section>

      <section className="content-section">
        <div className="section-intro">
          <div>
            <p className="eyebrow eyebrow--gold">Partner payment guide</p>
            <h2>520 sq ft boutique apartment — one bedroom.</h2>
          </div>
          <p>
            Figures below come from the broker investment proposal shared with us. The proposal itself flags that its
            artwork and its summary sheet disagree slightly on totals — treat them as partner guidance, not a quote.
          </p>
        </div>
        {PAYMENT_PLANS.map((plan) => (
          <div className="programme-grid" aria-label="Payment guide" key={plan.unit}>
            <div className="programme-card">
              <span>Unit</span>
              <strong>{plan.unit}</strong>
            </div>
            <div className="programme-card">
              <span>Total value</span>
              <strong>{plan.total}</strong>
            </div>
            <div className="programme-card">
              <span>Down payment</span>
              <strong>{plan.down}</strong>
            </div>
            <div className="programme-card">
              <span>Monthly plan</span>
              <strong>{plan.monthly}</strong>
            </div>
            <div className="programme-card">
              <span>Marketing perks</span>
              <strong>{plan.perk}</strong>
            </div>
            <div className="programme-card">
              <span>Delivery</span>
              <strong>{PROJECT.deliveryTimeline}</strong>
            </div>
          </div>
        ))}
        <div className="programme-grid" aria-label="Approval and consultant evidence" style={{ marginTop: 14 }}>
          {APPROVAL_FACTS.map((fact) => (
            <div className="programme-card" key={fact.label}>
              <span>{fact.label}</span>
              <strong>{fact.value}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="content-section">
        <div className="section-intro">
          <div>
            <p className="eyebrow eyebrow--gold">Why this address</p>
            <h2>Seven reasons investors are looking here.</h2>
          </div>
          <p>
            From rental demand to in-house management, these are the investment points published by the project.
          </p>
        </div>
        <div className="invest-grid">
          {INVESTMENT_POINTS.map((point) => (
            <article className="invest-card" key={point.title}>
              <span className="invest-icon">
                <img src={point.icon} alt="" />
              </span>
              <h3>{point.title}</h3>
              <p>{point.text}</p>
            </article>
          ))}
        </div>
        <div className="notice-card notice-card--wide">
          <Info size={16} />
          <p>
            Investment points are reproduced from the developer’s public website. Projected returns, rental demand
            and delivery timelines are statements of the developer, not guarantees. Independent legal, financial and
            technical due diligence is recommended before purchase.
          </p>
        </div>
        <div className="notice-card notice-card--wide">
          <Info size={16} />
          <p>
            *Prices shown anywhere in this gallery are indicative benchmarks (PKR 62,000/sq ft for shops,
            PKR 48,000–52,000/sq ft for residences) applied to the areas printed on the sanctioned drawings. The
            developer has not issued a price list for the drawn units; treat every figure as a conversation starter
            and confirm the final price, taxes and payment plan with sales.
          </p>
        </div>
      </section>

      <section className="content-section">
        <div className="section-intro">
          <div>
            <p className="eyebrow eyebrow--gold">Rooted & connected</p>
            <h2>In the middle of Lahore’s business district.</h2>
          </div>
          <p>
            Gulberg Main Boulevard places the tower minutes from the CBD, Canal Road, MM Alam Road and Ferozepur
            Road.
          </p>
        </div>
        <div className="location-card">
          <img src={asset('/assets/home/location-map.png')} alt="Serene Heights location map" loading="lazy" />
        </div>
      </section>

      <ContactStrip onExplore={onExplore} />
    </div>
  )
}

export function ContentPage({ tab, onExplore }: ContentPageProps) {
  return (
    <main className="content-page">
      {tab === 'project' && <ProjectPage onExplore={onExplore} />}
      {tab === 'amenities' && <AmenitiesPage onExplore={onExplore} />}
      {tab === 'investment' && <InvestmentPage onExplore={onExplore} />}
    </main>
  )
}
