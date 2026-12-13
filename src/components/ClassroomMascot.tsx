import React from 'react';

export const ClassroomMascotIcon: React.FC<{ className?: string }> = ({
  className = 'w-8 h-8',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Warm pastel circle frame */}
    <circle cx="24" cy="24" r="22" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="2.5" />
    {/* Cute rounded star-sprout character */}
    <path
      d="M24 8C24 8 20 12 20 15C20 16.8 21.8 18 24 18C26.2 18 28 16.8 28 15C28 12 24 8 24 8Z"
      fill="#10B981"
    />
    <path
      d="M24 16.5C16.8 16.5 12 21.2 12 27.5C12 33.8 16.8 38 24 38C31.2 38 36 33.8 36 27.5C36 21.2 31.2 16.5 24 16.5Z"
      fill="#FBBF24"
      stroke="#D97706"
      strokeWidth="2"
    />
    {/* Rosy cheeks */}
    <ellipse cx="17.5" cy="28.5" rx="2.3" ry="1.5" fill="#FB7185" opacity="0.7" />
    <ellipse cx="30.5" cy="28.5" rx="2.3" ry="1.5" fill="#FB7185" opacity="0.7" />
    {/* Smiling eyes */}
    <circle cx="19.5" cy="25.5" r="1.7" fill="#451A03" />
    <circle cx="28.5" cy="25.5" r="1.7" fill="#451A03" />
    {/* Happy smile */}
    <path
      d="M21.2 29.2C22 30.8 26 30.8 26.8 29.2"
      stroke="#451A03"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

export const StampStarCheck: React.FC<{ className?: string }> = ({
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M12 2.5L14.7 8.1L20.8 8.9L16.3 13.2L17.4 19.3L12 16.4L6.6 19.3L7.7 13.2L3.2 8.9L9.3 8.1L12 2.5Z"
      fill="currentColor"
      opacity="0.22"
    />
    <path
      d="M12 2.5L14.7 8.1L20.8 8.9L16.3 13.2L17.4 19.3L12 16.4L6.6 19.3L7.7 13.2L3.2 8.9L9.3 8.1L12 2.5Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M8.8 12.1L11 14.3L15.4 9.8"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
