// Minimal line icons (stroke = currentColor) for the navigation.
type P = { className?: string };
const S = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}
    strokeLinecap="round" strokeLinejoin="round" className={className ?? "h-5 w-5"}>
    {children}
  </svg>
);

export const Icon = {
  overview: (p: P) => <S {...p}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></S>,
  tenants: (p: P) => <S {...p}><path d="M3 21V7l6-4 6 4v14" /><path d="M15 21V11l6 4v6" /><path d="M7 9h.01M7 13h.01M7 17h.01" /></S>,
  plans: (p: P) => <S {...p}><path d="M3 7a2 2 0 0 1 2-2h7l9 9-9 9-9-9V7Z" /><circle cx="8" cy="10" r="1.3" /></S>,
  payments: (p: P) => <S {...p}><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19" /></S>,
  catalog: (p: P) => <S {...p}><path d="M3.5 8 12 3l8.5 5-8.5 5-8.5-5Z" /><path d="m3.5 12 8.5 5 8.5-5" /><path d="m3.5 16 8.5 5 8.5-5" /></S>,
  ads: (p: P) => <S {...p}><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Z" /><path d="M15 8a4 4 0 0 1 0 8" /></S>,
  // Clean "sliders" settings icon (modern, not a busy gear).
  settings: (p: P) => <S {...p}><path d="M5 5v6M5 16v3M12 5v3M12 13v6M19 5v9M19 19v0" /><circle cx="5" cy="13.5" r="2" /><circle cx="12" cy="10.5" r="2" /><circle cx="19" cy="16.5" r="2" /></S>,
  back: (p: P) => <S {...p}><path d="m13 16-4-4 4-4" strokeLinecap="round" strokeLinejoin="round" /></S>,
  plus: (p: P) => <S {...p}><path d="M12 5v14M5 12h14" strokeLinecap="round" /></S>,
  phone: (p: P) => <S {...p}><path d="M5 4h3l2 5-2 1a12 12 0 0 0 5 5l1-2 5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" /></S>,
  message: (p: P) => <S {...p}><path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.5A8 8 0 1 1 21 12Z" /></S>,
  check: (p: P) => <S {...p}><path d="m5 12 4 4L19 6" strokeLinecap="round" strokeLinejoin="round" /></S>,
  close: (p: P) => <S {...p}><path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" /></S>,
  cash: (p: P) => <S {...p}><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 9v6M18 9v6" /></S>,
  card: (p: P) => <S {...p}><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19" /></S>,
  clock: (p: P) => <S {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" strokeLinecap="round" /></S>,
  clients: (p: P) => <S {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3 20a6 6 0 0 1 12 0" /><path d="M17 11a3 3 0 1 0-1-5.8" /><path d="M21 20a5 5 0 0 0-5-5" /></S>,
  products: (p: P) => <S {...p}><path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" /><path d="m3 8 9 5 9-5" /><path d="M12 13v8" /></S>,
  installments: (p: P) => <S {...p}><rect x="3.5" y="4.5" width="17" height="16" rx="2" /><path d="M3.5 9h17M8 3v3M16 3v3" /><path d="M7.5 13h3M7.5 16.5h3M14 13h2.5" /></S>,
  broadcasts: (p: P) => <S {...p}><path d="m22 3-10 9" /><path d="M22 3 15 21l-4-8-8-4 19-6Z" /></S>,
  account: (p: P) => <S {...p}><circle cx="12" cy="8" r="3.5" /><path d="M5 21a7 7 0 0 1 14 0" /></S>,
  promos: (p: P) => <S {...p}><path d="M5 4h10l5 5v11H5z" /><path d="M15 4v5h5" /><path d="M9 14l3 3 4-4" /></S>,
  referrals: (p: P) => <S {...p}><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M8 11l8-4M8 13l8 4" /></S>,
  audit: (p: P) => <S {...p}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></S>,
  users: (p: P) => <S {...p}><circle cx="9" cy="9" r="3.5" /><circle cx="17" cy="9" r="2.5" /><path d="M3 19c0-3 3-5 6-5s6 2 6 5" /></S>,
  bell: (p: P) => <S {...p}><path d="M6 10a6 6 0 0112 0c0 4 2 5 2 6H4c0-1 2-2 2-6z" /><path d="M10 19a2 2 0 004 0" /></S>,
  search: (p: P) => <S {...p}><circle cx="11" cy="11" r="6" /><path d="m20 20-3-3" strokeLinecap="round" /></S>,
  chevron: (p: P) => <S {...p}><path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" /></S>,
};

export type IconName = keyof typeof Icon;
