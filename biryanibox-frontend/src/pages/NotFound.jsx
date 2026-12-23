import React from 'react';
import { Link } from 'react-router-dom';

// Unknown paths land here instead of silently redirecting home, so a stale or
// mistyped link reads as a 404 rather than a confusing "nothing happened".
export default function NotFound() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-[#FBF7EF] px-6 text-center">
      <p className="text-xs font-black uppercase tracking-[0.25em] text-amber-700">404 — Page not found</p>
      <h1 className="mt-3 text-4xl md:text-5xl font-black tracking-tight text-gray-900">
        This plate is empty.
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-gray-600">
        The page you are looking for has moved or never existed. Head back to the menu and pick
        something good instead.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/"
          className="px-6 py-3 rounded-full bg-amber-500 text-white text-xs font-black uppercase tracking-wider hover:bg-amber-600 transition-colors"
        >
          Back to menu
        </Link>
        <Link
          to="/contact"
          className="px-6 py-3 rounded-full border border-gray-300 text-gray-800 text-xs font-black uppercase tracking-wider hover:bg-gray-100 transition-colors"
        >
          Contact us
        </Link>
      </div>
    </main>
  );
}
