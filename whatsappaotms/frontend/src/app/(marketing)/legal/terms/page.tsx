import type { Metadata } from "next";

import { TERMS_LAST_UPDATED, TERMS_SECTIONS } from "@/content/terms";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description:
    "Terms & Conditions for the AOTMS Global Private Limited WhatsApp automation platform.",
};

/**
 * The full-page version linked from the sign-in terms dialog. It is not linked
 * from the marketing navigation or footer: the sign-in dialog is the only way
 * in, so the terms stay attached to the moment of agreement.
 */
export default function TermsPage() {
  return (
    <section className="mx-auto w-full max-w-3xl px-5 py-20 lg:px-8">
      <p className="text-xs font-semibold tracking-[0.14em] text-brand uppercase">
        Legal
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
        Terms &amp; Conditions
      </h1>
      <p className="mt-4 text-sm text-muted-foreground">
        Last updated {TERMS_LAST_UPDATED}
      </p>

      <div className="mt-10 space-y-10 text-sm leading-relaxed text-muted-foreground">
        {TERMS_SECTIONS.map((section, index) => (
          <section key={section.id}>
            <h2
              className="scroll-mt-24 text-base font-semibold text-foreground"
              id={`section-${section.id}`}
            >
              {index + 1}. {section.title}
            </h2>
            <div className="mt-3 space-y-3">
              {section.blocks.map((block, blockIndex) =>
                Array.isArray(block) ? (
                  <ul key={blockIndex} className="list-disc space-y-1.5 pl-5">
                    {block.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p key={blockIndex}>{block}</p>
                ),
              )}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}
