import React from 'react';
import { INGREDIENT_LAYERS } from '../../data/landingData';

export default function IngredientsSection() {
  return (
    <section id="ingredients" className="bb-section bb-ingredients">
      <div className="bb-container">
        <div className="bb-section-head">
          <span className="bb-eyebrow">ANATOMY OF THE HANDI</span>
          <h2 className="bb-section-title">
            Nine deliberate layers,
            <span className="bb-serif-italic"> composed in silence.</span>
          </h2>
          <p className="bb-section-lead">
            From the porcelain steam seal to the final touch of hand-churned raita, every component
            earns its place along the central axis.
          </p>
        </div>

        <div className="bb-ingredients-grid">
          {INGREDIENT_LAYERS.map((layer) => (
            <article key={layer.order} className={`bb-ingredient-card accent-${layer.accent}`}>
              <div className="bb-ingredient-top">
                <span className="bb-ingredient-order">{layer.order}</span>
                <span className="bb-ingredient-origin">{layer.origin}</span>
              </div>
              <h3 className="bb-ingredient-name">{layer.name}</h3>
              <p className="bb-ingredient-desc">{layer.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
