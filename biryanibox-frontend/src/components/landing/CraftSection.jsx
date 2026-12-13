import React from 'react';
import { CRAFT_PILLARS } from '../../data/landingData';

export default function CraftSection({ onOrderNow }) {
  return (
    <section id="craft" className="bb-section bb-craft">
      <div className="bb-container">
        <div className="bb-craft-layout">
          <div className="bb-craft-intro">
            <span className="bb-eyebrow">OUR CRAFT · DUM PUKHT</span>
            <h2 className="bb-section-title">
              Traditional craft,
              <span className="bb-serif-italic"> measured to the degree.</span>
            </h2>
            <p className="bb-section-lead">
              Royal biryani is never rushed. Inside our sealed porcelain vessels, steam circulates
              quietly—turning aged basmati, marrow-rich cuts, and whole botanicals into a single
              unified perfume.
            </p>
            <blockquote className="bb-craft-quote">
              “Flavour you can see. Craft you can feel. Biryani, revealed.”
            </blockquote>
            <button type="button" className="bb-btn-secondary" onClick={onOrderNow}>
              Reserve a Freshly Sealed Handi
            </button>
          </div>

          <div className="bb-craft-pillars">
            {CRAFT_PILLARS.map((pillar) => (
              <div key={pillar.title} className="bb-pillar-row">
                <div className="bb-pillar-metric">{pillar.number}</div>
                <div className="bb-pillar-content">
                  <h3>{pillar.title}</h3>
                  <p>{pillar.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
