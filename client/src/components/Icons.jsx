import React from 'react';

const base = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

export function IconEye({ off = false }) {
  return off ? (
    <svg {...base}>
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-10-8-10-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg {...base}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function IconCopy() {
  return (
    <svg {...base} width={14} height={14}>
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function IconArrowUpRight({ size = 19 }) {
  return (
    <svg {...base} width={size} height={size}>
      <line x1="7" y1="17" x2="17" y2="7" />
      <polyline points="8 7 17 7 17 16" />
    </svg>
  );
}

export function IconTransfer() {
  return (
    <svg {...base} width={15} height={15}>
      <path d="M12 19V5" />
      <polyline points="6 11 12 5 18 11" />
    </svg>
  );
}

export function IconDeposit() {
  return (
    <svg {...base} width={15} height={15}>
      <path d="M12 5v14" />
      <polyline points="18 13 12 19 6 13" />
    </svg>
  );
}

export function IconSearch() {
  return (
    <svg {...base} width={15} height={15}>
      <circle cx="11" cy="11" r="7" />
      <line x1="20" y1="20" x2="16.2" y2="16.2" />
    </svg>
  );
}

export function IconStarMark() {
  return (
    <svg viewBox="0 0 200 200" fill="currentColor" className="lime-star-mark" aria-hidden="true">
      <path d="M100 0C107 62 138 93 200 100C138 107 107 138 100 200C93 138 62 107 0 100C62 93 93 62 100 0Z" />
    </svg>
  );
}
