"use client";

import * as React from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { ShieldCheck, X } from "lucide-react";

import { site } from "@/config/site";
import {
  TERMS_COMPANY,
  TERMS_LAST_UPDATED,
  TERMS_SECTIONS,
  type TermsBlock,
} from "@/content/terms";
import { cn } from "@/lib/utils";

/**
 * Terms & Conditions dialog opened from the sign-in checkbox. Reads as a
 * document: a fixed header, a scrollable body with section chips that jump to
 * each clause, and a footer that can agree on the visitor's behalf.
 */
export function TermsModal({
  open,
  onOpenChange,
  onAgree,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAgree: () => void;
}) {
  const sectionRefs = React.useRef(new Map<string, HTMLElement>());

  function jumpTo(id: string) {
    sectionRefs.current.get(id)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <Dialog.Content
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[90dvh] w-[calc(100vw-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-border bg-card text-card-foreground shadow-[0_24px_64px_-24px_rgba(16,16,16,0.45)] focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
          data-theme="sheet"
        >
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-6 pt-6 pb-5 sm:px-8 sm:pt-7">
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                <ShieldCheck
                  aria-hidden="true"
                  className="size-3.5 text-brand"
                />
                {TERMS_COMPANY.legalName}
              </p>
              <Dialog.Title className="mt-2 font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
                Terms &amp; Conditions
              </Dialog.Title>
              <Dialog.Description className="mt-2 text-xs text-muted-foreground">
                Last updated {TERMS_LAST_UPDATED}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close terms and conditions"
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-brand/25 focus-visible:outline-none"
            >
              <X aria-hidden="true" className="size-5" />
            </Dialog.Close>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-6 sm:px-8">
            <nav aria-label="Terms sections" className="flex flex-wrap gap-2">
              {TERMS_SECTIONS.map((section, index) => (
                <button
                  key={section.id}
                  className="rounded-full bg-secondary px-3 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand/25 focus-visible:outline-none"
                  onClick={() => jumpTo(section.id)}
                  type="button"
                >
                  {index + 1}. {section.title}
                </button>
              ))}
            </nav>

            <div className="mt-7 space-y-8">
              {TERMS_SECTIONS.map((section, index) => (
                <section
                  key={section.id}
                  ref={(node) => {
                    if (node) sectionRefs.current.set(section.id, node);
                    else sectionRefs.current.delete(section.id);
                  }}
                >
                  <h2 className="scroll-mt-2 font-serif text-xl font-medium tracking-tight text-foreground">
                    {index + 1}. {section.title}
                  </h2>
                  <TermsBlocks blocks={section.blocks} />
                </section>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-6 py-4 sm:px-8">
            <Link
              className="text-xs font-semibold text-brand underline-offset-4 transition-colors hover:text-brand/80 hover:underline focus-visible:ring-2 focus-visible:ring-brand/25 focus-visible:outline-none"
              href={site.links.terms}
              rel="noreferrer"
              target="_blank"
            >
              Open full page
            </Link>
            <div className="flex items-center gap-2.5">
              <Dialog.Close className="h-10 rounded-full border border-border px-5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-brand/25 focus-visible:outline-none">
                Close
              </Dialog.Close>
              <button
                className="h-10 rounded-full bg-brand px-6 text-xs font-semibold text-brand-foreground shadow-sm transition-all hover:-translate-y-0.5 hover:bg-brand/90 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-brand/25 focus-visible:outline-none active:translate-y-0"
                onClick={onAgree}
                type="button"
              >
                I agree
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function TermsBlocks({
  blocks,
  className,
}: {
  blocks: TermsBlock[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mt-3 space-y-3 text-[13px] leading-relaxed text-muted-foreground",
        className,
      )}
    >
      {blocks.map((block, index) =>
        Array.isArray(block) ? (
          <ul key={index} className="list-disc space-y-1.5 pl-5">
            {block.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : (
          <p key={index}>{block}</p>
        ),
      )}
    </div>
  );
}
