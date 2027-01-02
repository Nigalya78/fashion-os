import type { ComponentProps, ReactNode } from "react";

// A few line icons, drawn on a 24px grid, so the apps need no icon library.
const icon = (paths: ReactNode) =>
  function Icon({ className = "h-5 w-5", ...props }: ComponentProps<"svg">) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round"
        strokeLinejoin="round" aria-hidden className={className} {...props}>
        {paths}
      </svg>
    );
  };

export const HomeIcon = icon(<><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M10 21v-6h4v6" /></>);
export const OrderIcon = icon(<><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>);
export const ProductIcon = icon(<><path d="M8 3 3 6l2 5 2-1v11h10V10l2 1 2-5-5-3a4 4 0 0 1-8 0z" /></>);
export const CategoryIcon = icon(<><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" /></>);
export const DeliveryIcon = icon(<><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="1.8" /><circle cx="17" cy="18" r="1.8" /></>);
export const PaletteIcon = icon(<><path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.4.3-2.8 2-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z" /><path d="M7.5 11h.01M10 7.5h.01M14.5 7.5h.01" strokeWidth={2.6} /></>);
export const StoreIcon = icon(<><path d="M4 9 5.5 4h13L20 9a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0A2.7 2.7 0 0 1 4 9z" /><path d="M5 12v8h14v-8" /></>);
export const BagIcon = icon(<><path d="M5 8h14l-1 13H6z" /><path d="M9 10V6a3 3 0 0 1 6 0v4" /></>);
export const MenuIcon = icon(<path d="M4 7h16M4 12h16M4 17h16" />);
export const CloseIcon = icon(<path d="M6 6l12 12M18 6 6 18" />);
export const SearchIcon = icon(<><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>);
export const ArrowIcon = icon(<path d="M5 12h14M13 6l6 6-6 6" />);
export const BackIcon = icon(<path d="M19 12H5M11 6l-6 6 6 6" />);
export const ExternalIcon = icon(<><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5H5V6h5" /></>);
export const PlusIcon = icon(<path d="M12 5v14M5 12h14" />);
export const CheckIcon = icon(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const SignOutIcon = icon(<><path d="M10 4H5v16h5" /><path d="M15 8l4 4-4 4M19 12H9" /></>);
export const CashIcon = icon(<><path d="M3 6h18v12H3z" /><circle cx="12" cy="12" r="2.8" /><path d="M6.5 9.5v.01M17.5 14.5v.01" strokeWidth={2.6} /></>);
export const ChartIcon = icon(<><path d="M4 4v16h16" /><path d="M8 16v-4M12 16V8M16 16v-6" /></>);
export const SizeIcon = icon(<><path d="M3 8h18v8H3z" /><path d="M7 8v3M11 8v4M15 8v3M19 8v4" /></>);
export const UserCheckIcon = icon(<><circle cx="10" cy="8" r="4" /><path d="M3 21a7 7 0 0 1 11-5.7M15 18l2 2 4-4" /></>);
export const HelpIcon = icon(<><path d="M4 5h16v11H9l-5 4z" /><path d="M10 8.7a2 2 0 1 1 2.6 2c-.4.2-.6.4-.6.8M12 13.4h.01" /></>);
export const GlobeIcon = icon(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z" /></>);
export const SettingsIcon = icon(<><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>);
export const ClockIcon = icon(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>);
export const TagIcon = icon(<><path d="M4 4h8l8 8-8 8-8-8z" /><path d="M8 8h.01" strokeWidth={2.5} strokeLinecap="round" /></>);
export const StarIcon = icon(<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" />);
export const ChatIcon = icon(<><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12h5" /></>);
export const PeopleIcon = icon(<><circle cx="9" cy="8" r="3.5" /><path d="M3 20a6 6 0 0 1 12 0M15.5 5a3.5 3.5 0 0 1 0 6.5M17 14.5a6 6 0 0 1 4 5.5" /></>);
export const CardIcon = icon(<><path d="M3 5h18v14H3z" /><path d="M3 10h18M7 15h4" /></>);
