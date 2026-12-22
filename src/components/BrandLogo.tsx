'use client';

import React from 'react';

interface BrandLogoProps {
  variant?: 'default' | 'light';
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({ variant = 'default', size = 'md' }: BrandLogoProps) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-9 w-9';
  const textSize = size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-base';
  const badgeSize = size === 'sm' ? 'text-[10px] px-1.5 py-0.5' : size === 'lg' ? 'text-xs px-2 py-0.5' : 'text-[11px] px-1.5 py-0.5';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className={`${iconSize} shrink-0 drop-shadow-sm`}
        aria-hidden="true"
      >
        <path
          d="M16 0H64V48C64 56.8366 56.8366 64 48 64H16C7.16344 64 0 56.8366 0 48V16C0 7.16344 7.16344 0 16 0Z"
          fill="#FF6700"
        />
        <circle cx="32" cy="32" r="22" stroke="#FFFFFF" strokeWidth="4.2" />
        <path
          d="M44.5 23.5H27.5C24.4624 23.5 22 25.9624 22 29C22 32.0376 24.4624 34.5 27.5 34.5H36.5C39.5376 34.5 42 36.9624 42 40C42 43.0376 39.5376 45.5 36.5 45.5H19.5"
          stroke="#FFFFFF"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <path d="M22.5 18.5H41.5" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" />
        <path d="M22.5 45.5H38" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" />
      </svg>

      <div className="flex items-center gap-1.5">
        <span
          className={`font-nasalization tracking-[0.12em] uppercase ${textSize} ${
            variant === 'light' ? 'text-white' : 'text-brand-teal'
          }`}
        >
          SANTANENSE
        </span>
        <span
          className={`font-extrabold tracking-wider uppercase rounded-md ${badgeSize} ${
            variant === 'light'
              ? 'bg-brand-orange text-white'
              : 'bg-brand-orange text-white'
          }`}
        >
          PIX
        </span>
      </div>
    </div>
  );
}

export function BrandWatermark({ className = '' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="100" cy="100" r="82" stroke="currentColor" strokeWidth="14" />
      <path
        d="M148 68H84C72.9543 68 64 76.9543 64 88C64 99.0457 72.9543 108 84 108H116C127.046 108 136 116.954 136 128C136 139.046 127.046 148 116 148H52"
        stroke="currentColor"
        strokeWidth="15"
        strokeLinecap="round"
      />
    </svg>
  );
}
