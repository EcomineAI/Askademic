import React from 'react';

const GoogleCalendarLogo = ({ size = 17 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0, display: 'block' }}>
    <path fill="#FFFFFF" d="M18.5 5.5H5.5V18.5H18.5V5.5Z" />
    <path fill="#EA4335" d="M18.5 22L22 18.5H18.5V22Z" />
    <path fill="#FBBC04" d="M22 5.5H18.5V18.5H22V5.5Z" />
    <path fill="#34A853" d="M18.5 18.5H5.5V22H18.5V18.5Z" />
    <path fill="#188038" d="M2 18.5V20.5C2 21.33 2.67 22 3.5 22H5.5V18.5H2Z" />
    <path fill="#1967D2" d="M22 3.5C22 2.67 21.33 2 20.5 2H18.5V5.5H22V3.5Z" />
    <path fill="#4285F4" d="M18.5 2H3.5C2.67 2 2 2.67 2 3.5V18.5H5.5V5.5H18.5V2Z" />
    <text
      x="12"
      y="15.3"
      textAnchor="middle"
      fill="#4285F4"
      fontSize="8.8"
      fontWeight="800"
      fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      letterSpacing="-0.4"
    >
      31
    </text>
  </svg>
);

const btnStyles = `
.gcal-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  background: #ffffff;
  color: #1f2937;
  border: 1.5px solid #dadce0;
  border-radius: 9px;
  font-weight: 700;
  font-family: inherit;
  text-decoration: none;
  box-shadow: 0 1px 2px rgba(60, 64, 67, 0.08);
  transition: background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease, transform 0.12s ease;
  box-sizing: border-box;
  white-space: nowrap;
}
.gcal-btn:hover {
  background: #f8faff;
  border-color: #4285f4;
  box-shadow: 0 2px 6px rgba(66, 133, 244, 0.18);
  transform: translateY(-1px);
}
.gcal-btn:active {
  transform: translateY(0);
}
`;

const GoogleCalendarButton = ({ href, label = 'Add to Calendar', compact = false, fullWidth = false }) => (
  <>
    <style>{btnStyles}</style>
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={label}
      className="gcal-btn"
      style={{
        flex: fullWidth ? 1 : undefined,
        padding: compact ? '0.35rem 0.7rem' : '0.62rem 0.9rem',
        fontSize: compact ? '0.76rem' : '0.82rem',
        borderRadius: compact ? 8 : 9,
      }}
    >
      <GoogleCalendarLogo size={compact ? 15 : 17} />
      <span>{label}</span>
    </a>
  </>
);

export default GoogleCalendarButton;
