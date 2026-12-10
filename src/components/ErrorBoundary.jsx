import React from 'react';

// Ako se aplikacija sruši, umjesto crnog ekrana prikaži grešku (da se može javiti šta piše)
// i pokušaj ponovo za minutu. OK na daljinskom odmah ponovo pokreće.
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
    this.onKey = (e) => {
      if (e.key === 'Enter') window.location.reload();
    };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch() {
    window.addEventListener('keydown', this.onKey);
    this.timer = setTimeout(() => window.location.reload(), 60 * 1000);
  }

  componentWillUnmount() {
    window.removeEventListener('keydown', this.onKey);
    clearTimeout(this.timer);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="crash">
        <h1>Greška u aplikaciji</h1>
        <p>Pošaljite fotografiju ovog ekrana. Aplikacija se ponovo pokreće za minutu (ili pritisnite OK).</p>
        <pre>{`${error && error.message ? error.message : String(error)}\n\n${(error && error.stack) || ''}`.slice(0, 1500)}</pre>
        <p className="crash-ua">{navigator.userAgent}</p>
      </div>
    );
  }
}
