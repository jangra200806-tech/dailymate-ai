"use client";

import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, Check, Sparkles } from "lucide-react";

import { HeroPreview } from "./hero-preview";
import { Logo } from "./logo";
import { Planner } from "./planner";

const YEAR = new Date().getFullYear();

export function DailyMateApp() {
  // Bumping this counter asks the Planner to fill in and run the sample request.
  const [sampleRequest, setSampleRequest] = useState(0);

  const handleHeroSample = () => {
    setSampleRequest((count) => count + 1);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("planner")?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  return (
    <div className="site-shell" id="top">
      <header className="site-header">
        <div className="container header-inner">
          <a href="#top" className="brand-link" aria-label="DailyMate AI — back to top">
            <Logo />
          </a>

          <nav className="main-nav" aria-label="Primary">
            <a href="#planner">Planner</a>
            <a href="#principles">Why DailyMate</a>
          </nav>

          <a href="#planner" className="header-cta">
            Start planning
            <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
      </header>

      <main>
        <section className="hero container" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow">
              <Sparkles size={13} aria-hidden="true" />
              Your AI-powered daily companion
            </p>

            <h1 id="hero-title">
              Make room for <em>what matters.</em>
            </h1>

            <p className="hero-lede">
              DailyMate AI turns your priorities, energy, and available time into
              a realistic plan for today — not another endless to-do list.
            </p>

            <div className="hero-actions">
              <a href="#planner" className="button button-dark">
                Plan my day
                <span className="button-icon" aria-hidden="true">
                  <ArrowDownRight size={17} />
                </span>
              </a>
              <button type="button" className="button button-quiet" onClick={handleHeroSample}>
                See a sample plan
                <ArrowUpRight size={16} aria-hidden="true" />
              </button>
            </div>

            <ul className="trust-list" aria-label="Good to know">
              <li>
                <span className="trust-check" aria-hidden="true">
                  <Check size={11} strokeWidth={3} />
                </span>
                No sign-up
              </li>
              <li>
                <span className="trust-check" aria-hidden="true">
                  <Check size={11} strokeWidth={3} />
                </span>
                Energy-aware planning
              </li>
              <li>
                <span className="trust-check" aria-hidden="true">
                  <Check size={11} strokeWidth={3} />
                </span>
                Private by default
              </li>
            </ul>
          </div>

          <HeroPreview />
        </section>

        <div className="dark-zone">
          <section
            id="planner"
            className="planner-section"
            aria-labelledby="planner-title"
          >
            <div className="container">
              <Planner sampleRequest={sampleRequest} />
            </div>
          </section>

          <section
            id="principles"
            className="principles-section"
            aria-labelledby="principles-title"
          >
            <div className="container">
              <div className="principles-intro">
                <p className="eyebrow eyebrow-light">
                  <span className="eyebrow-line" aria-hidden="true" />
                  Why DailyMate
                </p>
                <h2 id="principles-title">
                  A small tool with a few <em>strong opinions.</em>
                </h2>
              </div>

              <div className="principles-grid">
                <article className="principle">
                  <span className="principle-number">01</span>
                  <h3>Priorities first.</h3>
                  <p>
                    Your most important task gets the clearest window — not
                    whatever shouts the loudest.
                  </p>
                </article>
                <article className="principle">
                  <span className="principle-number">02</span>
                  <h3>Energy is information.</h3>
                  <p>
                    Low-energy days get a gentler pace. High-energy days get
                    room for deeper work. Both are real plans.
                  </p>
                </article>
                <article className="principle">
                  <span className="principle-number">03</span>
                  <h3>Your day stays yours.</h3>
                  <p>
                    No account, no saved history, no tracking. Your plan is
                    generated on demand and then forgotten.
                  </p>
                </article>
              </div>
            </div>
          </section>

          <footer className="site-footer">
            <div className="container footer-inner">
              <div className="footer-brand">
                <a href="#top" className="brand-link" aria-label="DailyMate AI — back to top">
                  <Logo />
                </a>
                <p>Make room for what matters.</p>
              </div>

              <div className="footer-meta">
                <nav className="footer-nav" aria-label="Footer">
                  <a href="#planner">Planner</a>
                  <a href="#principles">Why DailyMate</a>
                </nav>
                <p>© {YEAR} DailyMate AI. Built for calmer, clearer days.</p>
              </div>
            </div>
          </footer>
        </div>
      </main>
    </div>
  );
}
