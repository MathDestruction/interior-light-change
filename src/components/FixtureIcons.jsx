import React from 'react';

export function FixtureIcon({ id, className = 'w-4 h-4' }) {
  const common = {
    className,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };

  switch (id) {
    case 'sconces':
      return (
        <svg {...common}>
          <line x1="8.5" y1="4.5" x2="8.5" y2="19.5" />
          <line x1="15.5" y1="4.5" x2="15.5" y2="19.5" />
          <line x1="6.5" y1="12" x2="10.5" y2="12" />
          <line x1="13.5" y1="12" x2="17.5" y2="12" />
        </svg>
      );
    case 'floor':
      return (
        <svg {...common}>
          <path d="M7 20h6" />
          <path d="M10 20V10.5l5.5-4.5" />
          <path d="M13.5 5l5 2.5-2 4-5-2.5z" />
        </svg>
      );
    case 'pendant':
      return (
        <svg {...common}>
          <line x1="12" y1="3" x2="12" y2="10" />
          <path d="M3.5 14.5c2.5-3.5 5.5-4.5 8.5-4.5s6 1 8.5 4.5c-2.5 1.5-5.5 2-8.5 2s-6-.5-8.5-2z" />
          <circle cx="12" cy="14" r="1.4" />
        </svg>
      );
    case 'table':
      return (
        <svg {...common}>
          <path d="M7.5 19.5h9l-1-3h-7l-1 3z" />
          <path d="M9 16.5c-2.8-1.4-3.8-4.5-2.6-7.4C7.4 6.6 9.5 5 12 5s4.6 1.6 5.6 4.1c1.2 2.9.2 6-2.6 7.4" />
          <line x1="12" y1="12.5" x2="12" y2="16.5" />
          <circle cx="12" cy="11" r="1.2" />
        </svg>
      );
    case 'candle':
      return (
        <svg {...common}>
          <rect x="6" y="8" width="12" height="12" rx="1" />
          <path d="M9 8V5.5h6V8" />
          <rect x="10" y="13.5" width="4" height="6.5" rx="0.5" />
          <path d="M12 10.2c.9 1.1.9 2.3 0 3-.9-.7-.9-1.9 0-3z" />
        </svg>
      );
    case 'moon':
      return (
        <svg {...common}>
          <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z" />
        </svg>
      );
    case 'sun':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4" />
          <line x1="12" y1="3" x2="12" y2="5.2" />
          <line x1="12" y1="18.8" x2="12" y2="21" />
          <line x1="3" y1="12" x2="5.2" y2="12" />
          <line x1="18.8" y1="12" x2="21" y2="12" />
          <line x1="5.6" y1="5.6" x2="7.2" y2="7.2" />
          <line x1="16.8" y1="16.8" x2="18.4" y2="18.4" />
          <line x1="18.4" y1="5.6" x2="16.8" y2="7.2" />
          <line x1="7.2" y1="16.8" x2="5.6" y2="18.4" />
        </svg>
      );
    case 'power':
      return (
        <svg {...common}>
          <line x1="12" y1="3.5" x2="12" y2="11.5" />
          <path d="M7.4 6.6a7.5 7.5 0 1 0 9.2 0" />
        </svg>
      );
    case 'volume-on':
      return (
        <svg {...common}>
          <path d="M11 6L6.5 9.5H3.5v5h3L11 18V6z" />
          <path d="M15 9.2a4 4 0 0 1 0 5.6" />
          <path d="M17.8 6.8a7.5 7.5 0 0 1 0 10.4" />
        </svg>
      );
    case 'volume-off':
      return (
        <svg {...common}>
          <path d="M11 6L6.5 9.5H3.5v5h3L11 18V6z" />
          <line x1="15.5" y1="9.5" x2="20.5" y2="14.5" />
          <line x1="20.5" y1="9.5" x2="15.5" y2="14.5" />
        </svg>
      );
    default:
      return null;
  }
}
