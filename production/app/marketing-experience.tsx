"use client";

import Link from "next/link";
import { useState } from "react";

const photos = {
  hero: "https://images.unsplash.com/photo-1572211281255-bb9fd6f3ca0e?auto=format&fit=crop&w=2200&q=85",
  grid: "https://images.unsplash.com/photo-1572211281255-bb9fd6f3ca0e?auto=format&fit=crop&w=900&q=80",
  engineer: "https://images.unsplash.com/photo-1742112125554-fdb788faedaa?auto=format&fit=crop&w=900&q=80",
  site: "https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=900&q=80",
  wind: "https://images.unsplash.com/photo-1698926015024-1f6d41d64a19?auto=format&fit=crop&w=900&q=80",
};

const modules = [
  { n: "01", title: "Contract intelligence", desc: "Bring clauses, obligations, notices and commercial records into one controlled project view.", icon: "§" },
  { n: "02", title: "Evidence library", desc: "Keep source documents, versions, references and findings connected and traceable.", icon: "▤" },
  { n: "03", title: "Gap engine", desc: "Compare the evidenced position with the required position and expose what is missing.", icon: "⌁" },
  { n: "04", title: "Project controls", desc: "Connect engineering, procurement, installation, testing and commissioning milestones.", icon: "⌖" },
  { n: "05", title: "Accountability", desc: "Turn each accepted gap into an owned action, due date, dependency and status.", icon: "✓" },
  { n: "06", title: "Controlled AI", desc: "AI proposes evidence-linked findings for authorized people to review and approve.", icon: "✳" },
];

const sampleIssues = [
  { id: "GAP-024", severity: "Critical", title: "Commissioning records not linked to acceptance criteria", owner: "Commissioning Manager", due: "2 days", status: "Needs review", detail: "The current evidence set does not demonstrate that every required test record is linked to the applicable acceptance criterion. Attach the approved test pack and record the responsible reviewer." },
  { id: "GAP-031", severity: "High", title: "Variation instruction lacks a complete approval trail", owner: "Commercial Manager", due: "5 days", status: "Action open", detail: "The instruction is present, but the approval and valuation trail is incomplete. Reconcile the instruction, correspondence, quotation and formal determination." },
  { id: "GAP-038", severity: "Medium", title: "Procurement submittal register needs status reconciliation", owner: "Procurement Lead", due: "8 days", status: "In progress", detail: "Several submittals need a consistent review status and a reference to the latest approved revision before procurement release." },
];

const steps = ["Evidence", "Position", "Gap", "Impact", "Action", "Outcome"];

export default function MarketingExperience() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const [selectedIssue, setSelectedIssue] = useState(0);
  const [activeStep, setActiveStep] = useState(2);
  const [faqOpen, setFaqOpen] = useState(0);
  const [annual, setAnnual] = useState(false);
  const issue = sampleIssues[selectedIssue];

  return (
    <main className="gc-site">
      <header className="gc-nav">
        <Link href="/" className="gc-brand"><span className="gc-mark">G</span><span>GAP CONTROLS<small>CONTRACT & PROJECT INTELLIGENCE</small></span></Link>
        <button className="gc-menu-button" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? "✕" : "☰"}</button>
        <nav className={`gc-links ${menuOpen ? "is-open" : ""}`}>
          <a href="#platform" onClick={() => setMenuOpen(false)}>Platform</a><a href="#workflow" onClick={() => setMenuOpen(false)}>How it works</a><a href="#industries" onClick={() => setMenuOpen(false)}>Industries</a><a href="#security" onClick={() => setMenuOpen(false)}>Trust</a><a href="#pricing" onClick={() => setMenuOpen(false)}>Pricing</a>
        </nav>
        <div className="gc-nav-actions"><Link href="/sign-in" className="gc-signin">Sign in</Link><Link href="/sign-up" className="gc-button gc-button-primary">Start workspace <span>↗</span></Link></div>
      </header>

      <section className="gc-hero">
        <div className="gc-hero-image" role="img" aria-label="Electrical infrastructure and energy project landscape" />
        <div className="gc-hero-shade" />
        <div className="gc-hero-content">
          <div className="gc-eyebrow gc-eyebrow-light"><span className="gc-pulse" /> CONTRACT & PROJECT INTELLIGENCE</div>
          <h1>See the gap.<br /><em>Control the outcome.</em></h1>
          <p>One evidence-led workspace for contracts, project controls, obligations, risk and accountable execution across energy and infrastructure projects.</p>
          <div className="gc-hero-actions"><Link href="/sign-up" className="gc-button gc-button-primary gc-button-large">Create your workspace <span>→</span></Link><a href="#live-demo" className="gc-button gc-button-glass gc-button-large">Explore the live demo <span>↓</span></a></div>
          <div className="gc-hero-proof"><span>Evidence-linked decisions</span><span>Human-controlled AI</span><span>Private workspaces</span></div>
        </div>
        <div className="gc-hero-caption"><span>01 / 04</span><span>ENERGY · EPC · INFRASTRUCTURE</span></div>
      </section>

      <section className="gc-trust-strip"><span>BUILT FOR COMPLEX PROJECT DELIVERY</span><div>OWNERS & DEVELOPERS</div><div>EPC CONTRACTORS</div><div>CONSULTANTS & PMC</div><div>COMMERCIAL TEAMS</div></section>

      <section className="gc-section gc-intro" id="platform">
        <div className="gc-section-heading"><div className="gc-eyebrow">THE OPERATING SYSTEM</div><h2>From disconnected records<br />to <em>controlled delivery.</em></h2><p>Bring the contractual and physical project picture together. Every finding should point to its source, explain its consequence and lead to a managed next step.</p></div>
        <div className="gc-module-grid">{modules.map((m) => <article className="gc-module" key={m.n}><div className="gc-module-top"><span>{m.n}</span><b>{m.icon}</b></div><h3>{m.title}</h3><p>{m.desc}</p><span className="gc-card-arrow">↗</span></article>)}</div>
      </section>

      <section className="gc-demo-section" id="live-demo">
        <div className="gc-section gc-demo-layout">
          <div className="gc-demo-copy"><div className="gc-eyebrow">INTERACTIVE PRODUCT TOUR</div><h2>A clearer view of<br /><em>what needs attention.</em></h2><p>Explore a sample project dashboard. Switch views and select an issue to see how evidence, risk and corrective action connect. The sample figures are illustrative, not live customer data.</p>
          <div className="gc-demo-tabs" role="tablist" aria-label="Demo views">
            <button className={activeTab === "overview" ? "active" : ""} onClick={() => setActiveTab("overview")} role="tab" aria-selected={activeTab === "overview"}>Overview</button>
            <button className={activeTab === "gaps" ? "active" : ""} onClick={() => setActiveTab("gaps")} role="tab" aria-selected={activeTab === "gaps"}>Gap register</button>
            <button className={activeTab === "milestones" ? "active" : ""} onClick={() => setActiveTab("milestones")} role="tab" aria-selected={activeTab === "milestones"}>Milestones</button>
          </div>
          </div>
          <div className="gc-dashboard">
            <div className="gc-dashboard-top"><div><span className="gc-dash-dot" /> DEMO PROJECT / NORTH GRID EXPANSION</div><span className="gc-demo-label">ILLUSTRATIVE DATA</span></div>
            {activeTab === "overview" && <><div className="gc-kpis"><div><small>Open gaps</small><b>18</b><span>6 material</span></div><div><small>Actions due</small><b>09</b><span>3 urgent</span></div><div><small>Evidence items</small><b>247</b><span>92% linked</span></div></div><div className="gc-dash-columns"><div className="gc-dash-panel"><h4>Priority issues</h4>{sampleIssues.map((x,i)=><button key={x.id} className={`gc-issue-row ${selectedIssue===i?"chosen":""}`} onClick={()=>setSelectedIssue(i)}><span className={`gc-severity ${x.severity.toLowerCase()}`}>{x.severity}</span><b>{x.title}</b><small>{x.id} · {x.due}</small></button>)}</div><div className="gc-dash-panel gc-selected"><h4>Selected finding</h4><span className="gc-selected-id">{issue.id} / {issue.status}</span><b>{issue.title}</b><p>{issue.detail}</p><div className="gc-owner"><span>ACCOUNTABLE OWNER</span><strong>{issue.owner}</strong></div><div className="gc-owner"><span>TARGET RESPONSE</span><strong>{issue.due}</strong></div></div></div></>}
            {activeTab === "gaps" && <div className="gc-register"><div className="gc-register-head"><span>FINDING</span><span>OWNER</span><span>STATUS</span></div>{sampleIssues.map((x,i)=><button key={x.id} className={`gc-register-row ${selectedIssue===i?"chosen":""}`} onClick={()=>setSelectedIssue(i)}><span><b>{x.id}</b><small>{x.title}</small></span><span>{x.owner}</span><span className="gc-register-status">{x.status}</span></button>)}</div>}
            {activeTab === "milestones" && <div className="gc-milestones"><div className="gc-milestone-progress"><span style={{width:"64%"}} /></div>{["Engineering & design","Procurement","Installation","Testing","Commissioning","Put into service"].map((x,i)=><div className="gc-milestone" key={x}><span className={i<3?"done":i===3?"current":""}>{i<3?"✓":String(i+1).padStart(2,"0")}</span><div><b>{x}</b><small>{i<3?"Stage evidence recorded":i===3?"Current control point":"Awaiting predecessor completion"}</small></div><em>{i<3?"Recorded":i===3?"In progress":"Planned"}</em></div>)}</div>}
            <div className="gc-dashboard-foot"><span>Sample workspace · no live records</span><span>GAP CONTROLS <b>↗</b></span></div>
          </div>
        </div>
      </section>

      <section className="gc-section gc-workflow" id="workflow">
        <div className="gc-workflow-heading"><div><div className="gc-eyebrow">THE GAP CONTROL LOOP</div><h2>Every gap has a path<br />to <em>closure.</em></h2></div><p>Select a stage to understand how the workspace moves from source evidence to a verified outcome.</p></div>
        <div className="gc-loop">
          <div className="gc-loop-steps">{steps.map((s,i)=><button key={s} onClick={()=>setActiveStep(i)} className={activeStep===i?"active":""}><span>{String(i+1).padStart(2,"0")}</span><b>{s}</b><i>→</i></button>)}</div>
          <div className="gc-loop-detail"><div className="gc-loop-number">0{activeStep+1}</div><div><div className="gc-eyebrow">STEP {activeStep+1} / 6</div><h3>{["Establish the evidence","Determine the actual position","Identify the control gap","Understand consequence and exposure","Assign corrective action","Verify and record the outcome"][activeStep]}</h3><p>{["Collect the approved contract, drawings, specifications, correspondence, registers and field records with source references.","Establish what the records demonstrate today, including document status, dates, revisions and responsible parties.","Compare the evidenced position against the applicable obligation, acceptance criterion or project control.","Assess time, cost, quality, safety and operational implications using the available evidence and stated assumptions.","Define the next action, accountable owner, target date, dependencies and approval route.","Confirm closure evidence, reviewer decision and audit history. Keep unresolved items visible until verified."][activeStep]}</p></div></div>
        </div>
      </section>

      <section className="gc-image-band" id="industries">
        <div className="gc-image-card gc-image-wide"><img src={photos.site} alt="Engineer working on industrial infrastructure" /><div><span>PROJECT DELIVERY</span><h3>Connect site reality<br />to project controls.</h3></div></div>
        <div className="gc-image-card"><img src={photos.engineer} alt="Engineering professional reviewing technical information" /><div><span>ENGINEERING & DESIGN</span><h3>Make technical evidence actionable.</h3></div></div>
        <div className="gc-image-card"><img src={photos.wind} alt="Wind turbines across an energy landscape" /><div><span>ENERGY TRANSITION</span><h3>Control complex assets from plan to service.</h3></div></div>
      </section>

      <section className="gc-section gc-trust" id="security"><div className="gc-trust-copy"><div className="gc-eyebrow">TRUST IS A CONTROL, NOT A CLAIM</div><h2>Designed for accountable<br /><em>decision-making.</em></h2><p>Security and AI controls must be demonstrated in the deployed environment. The platform is built around tenant-scoped access, private evidence, traceable actions and human review. Capabilities remain clearly labelled until operationally verified.</p><Link href="/sign-up" className="gc-text-link">Explore your workspace <span>↗</span></Link></div><div className="gc-trust-list"><div><b>01</b><span><strong>Tenant-aware access</strong><small>Organization and project boundaries are enforced by the data layer.</small></span></div><div><b>02</b><span><strong>Evidence provenance</strong><small>Findings should retain document references and source context.</small></span></div><div><b>03</b><span><strong>Human approval</strong><small>AI output is a proposal, not an automatic commercial decision.</small></span></div><div><b>04</b><span><strong>Operational transparency</strong><small>Tested, configured and pending states are kept distinct.</small></span></div></div></section>

      <section className="gc-pricing" id="pricing"><div className="gc-section"><div className="gc-pricing-head"><div><div className="gc-eyebrow">COMMERCIAL MODEL</div><h2>Start focused.<br /><em>Scale with confidence.</em></h2><p>Indicative launch pricing for planning. Final entitlements, taxes and payment availability are confirmed during onboarding.</p></div><div className="gc-billing-toggle"><span className={!annual?"selected":""}>Monthly</span><button aria-label="Toggle annual billing" aria-pressed={annual} onClick={()=>setAnnual(!annual)} className={annual?"on":""}><i /></button><span className={annual?"selected":""}>Annual</span></div></div><div className="gc-price-grid"><article><span className="gc-plan-label">PROFESSIONAL</span><h3>Focused contract teams</h3><div className="gc-price"><b>SAR {annual?"6,990":"699"}</b><small>/{annual?"year":"month"}</small></div><p>For a single team establishing evidence-led contract control.</p><ul><li>Project and contract workspace</li><li>Evidence library and gap register</li><li>Action owners and deadlines</li><li>Team collaboration</li></ul><Link href="/sign-up" className="gc-button gc-button-outline">Create workspace ↗</Link></article><article className="featured"><span className="gc-plan-label">BUSINESS</span><h3>Multi-project organizations</h3><div className="gc-price"><b>SAR {annual?"19,990":"1,999"}</b><small>/{annual?"year":"month"}</small></div><p>For organizations coordinating contracts across active projects.</p><ul><li>Everything in Professional</li><li>Portfolio-level visibility</li><li>Advanced roles and controls</li><li>Priority implementation support</li></ul><Link href="/sign-up" className="gc-button gc-button-primary">Start a workspace ↗</Link></article><article><span className="gc-plan-label">ENTERPRISE</span><h3>Portfolio deployment</h3><div className="gc-price"><b>Custom</b></div><p>For enterprise governance, integration and deployment requirements.</p><ul><li>Tailored access architecture</li><li>Integration assessment</li><li>Security and implementation review</li><li>Enterprise support model</li></ul><Link href="/sign-up" className="gc-button gc-button-outline">Discuss requirements ↗</Link></article></div><small className="gc-pricing-note">Pricing shown is an illustrative launch proposal, not an active subscription offer.</small></div></section>

      <section className="gc-section gc-faq"><div className="gc-section-heading"><div className="gc-eyebrow">COMMON QUESTIONS</div><h2>Clarity before<br /><em>commitment.</em></h2></div><div className="gc-faq-list">{[{q:"Who is GAP CONTROLS designed for?",a:"Owners, EPC contractors, consultants, PMCs and commercial or project-control teams managing complex contracts and infrastructure delivery."},{q:"Does AI automatically approve contract positions?",a:"No. AI is designed to propose structured, evidence-linked analysis. Authorized people remain responsible for review and consequential decisions."},{q:"Can we start with one project?",a:"Yes. The onboarding flow is designed to start with an organization, one project and its first contract or evidence package."},{q:"Are the dashboard figures real?",a:"No. The interactive tour uses clearly labelled illustrative sample data. Your workspace data appears only after your organization is configured and records are added."}].map((f,i)=><div className={faqOpen===i?"open":""} key={f.q}><button onClick={()=>setFaqOpen(faqOpen===i?-1:i)} aria-expanded={faqOpen===i}><span>{f.q}</span><b>{faqOpen===i?"−":"+"}</b></button>{faqOpen===i&&<p>{f.a}</p>}</div>)}</div></section>

      <section className="gc-final"><div className="gc-eyebrow gc-eyebrow-light">START WITH ONE PROJECT</div><h2>Make the position clear.<br /><em>Make the next action count.</em></h2><p>Bring your contract and project evidence into a workspace built for traceable control and accountable delivery.</p><div className="gc-hero-actions"><Link href="/sign-up" className="gc-button gc-button-primary gc-button-large">Create your workspace ↗</Link><Link href="/sign-in" className="gc-button gc-button-glass gc-button-large">Sign in</Link></div></section>
      <footer className="gc-footer"><Link href="/" className="gc-brand"><span className="gc-mark">G</span><span>GAP CONTROLS<small>CONTRACT & PROJECT INTELLIGENCE</small></span></Link><span>Evidence-led control for complex projects.</span><div><Link href="/sign-in">Sign in</Link><Link href="/sign-up">Create account</Link><Link href="/assistant">AI Assistant</Link></div></footer>
    </main>
  );
}
