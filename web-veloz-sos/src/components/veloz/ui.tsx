import type { ReactNode } from "react";
export function LogoFull({className=""}:{className?:string}){ return <img src="/images/logo.jpg" alt="Veloz SOS" className={`rounded-lg ${className}`} />; }
export function HeaderBar({right}:{right?:ReactNode}){
  return <header className="bg-[#0F172A] text-white sticky top-0 z-40">
    <div className="max-w-7xl mx-auto px-4 h-16 flex items-center gap-4">
      <a href="/" className="flex items-center gap-2 shrink-0"><img src="/icon.png" alt="" className="h-9 w-9 rounded-md object-cover"/><span className="font-extrabold tracking-tight text-lg">VELOZ <span className="text-red-500">SOS</span></span></a>
      <span className="hidden md:inline text-xs text-slate-300 border-l border-white/20 pl-4">Roadside emergency network</span>
      <div className="ml-auto flex items-center gap-3">{right}</div>
    </div>
  </header>;
}
export const inputCls="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/30";
export const labelCls="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1";
export function Btn({children,onClick,color="blue",className="",type,disabled}:{children:ReactNode;onClick?:()=>void;color?:"blue"|"navy"|"red"|"ghost"|"green"|"amber";className?:string;type?:"button"|"submit";disabled?:boolean}){
  const c={blue:"bg-[#2563EB] text-white hover:bg-[#1D4ED8]",navy:"bg-[#0F172A] text-white hover:bg-[#1E293B]",red:"bg-[#EF4444] text-white hover:bg-[#DC2626]",ghost:"bg-white border border-slate-300 text-slate-700 hover:bg-slate-50",green:"bg-[#15803D] text-white hover:bg-[#166534]",amber:"bg-[#B45309] text-white hover:bg-[#92400E]"}[color];
  return <button type={type||"button"} disabled={disabled} onClick={onClick} className={`rounded-md px-4 py-2 text-sm font-semibold disabled:opacity-50 ${c} ${className}`}>{children}</button>;
}
export function Badge({children,tone="slate"}:{children:ReactNode;tone?:"slate"|"red"|"green"|"amber"|"blue"}){
  const t={slate:"bg-slate-100 text-slate-700",red:"bg-red-100 text-red-800",green:"bg-green-100 text-green-800",amber:"bg-amber-100 text-amber-800",blue:"bg-blue-100 text-blue-800"}[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${t}`}>{children}</span>;
}
export function Card({children,className=""}:{children:ReactNode;className?:string}){ return <section className={`bg-white rounded-lg border border-slate-200 shadow-sm ${className}`}>{children}</section>; }
export function Empty({children}:{children:ReactNode}){ return <div className="border border-dashed border-slate-300 rounded-lg p-8 text-center text-slate-500 text-sm bg-white">{children}</div>; }
export function Call911({className=""}:{className?:string}){ return <a href="tel:911" className={`flex items-center justify-center gap-2 rounded-md border-2 border-red-600 text-red-700 font-bold py-2.5 bg-white ${className}`}>📞 Call 911</a>; }
