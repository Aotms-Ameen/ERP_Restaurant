import React from 'react';
import { reportError } from '../services/monitoring';

// Catches render/lifecycle crashes so customers see a friendly recovery screen
// instead of a blank page, and forwards the error to monitoring when configured.
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    reportError(error, { componentStack: info?.componentStack });
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          background: '#FBF7EF',
          color: '#1F2937',
          fontFamily: '"DM Sans", system-ui, sans-serif',
        }}
      >
        <div style={{ maxWidth: 420, textAlign: 'center' }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ fontSize: 14, color: '#6B7280', marginBottom: 20, lineHeight: 1.6 }}>
            Please refresh the page to try again. If the problem continues, contact the Biryani Box
            team on WhatsApp or at ameen@aotms.com.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: '10px 22px',
              borderRadius: 12,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: 13,
              letterSpacing: '.04em',
              textTransform: 'uppercase',
              color: '#FFFFFF',
              background: 'linear-gradient(135deg, #F59E0B, #D97706)',
            }}
          >
            Reload page
          </button>
        </div>
      </div>
    );
  }
}
