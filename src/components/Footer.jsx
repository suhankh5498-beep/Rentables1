import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, ArrowUpRight } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-[#0D313D] text-[#FAF5EC] mt-auto border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-white/10">
          <div className="md:col-span-5 flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-[#FAF7F1] p-1.5 flex items-center justify-center shrink-0">
                <img
                  src="/assets/rentables-logo.png"
                  alt="Rentables"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <span className="font-heading font-bold tracking-[-0.02em] text-base block">
                  RENTABLES
                </span>
                <span className="text-[10px] uppercase tracking-[0.16em] text-[#F2B134] font-semibold">
                  Access Over Ownership
                </span>
              </div>
            </div>
            <p className="text-xs text-[#FAF5EC]/70 leading-relaxed max-w-[44ch]">
              Hyperlocal peer-to-peer gear exchange protected by two-stage quality inspection,
              Aadhaar KYC verification, and 50/50 split escrow settlement.
            </p>
          </div>

          <div className="md:col-span-4 grid grid-cols-2 gap-4 text-xs">
            <div className="flex flex-col gap-2">
              <span className="text-[10px] uppercase tracking-[0.15em] text-[#FAF5EC]/50 font-semibold">
                Marketplace
              </span>
              <Link to="/browse" className="text-[#FAF5EC]/85 hover:text-[#F2B134] transition-colors">
                Browse Gear
              </Link>
              <Link to="/owner" className="text-[#FAF5EC]/85 hover:text-[#F2B134] transition-colors">
                List Your Product
              </Link>
              <Link to="/renter" className="text-[#FAF5EC]/85 hover:text-[#F2B134] transition-colors">
                My Rentals
              </Link>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-[10px] uppercase tracking-[0.15em] text-[#FAF5EC]/50 font-semibold">
                Trust &amp; Care
              </span>
              <Link to="/kyc" className="text-[#FAF5EC]/85 hover:text-[#F2B134] transition-colors">
                Aadhaar KYC
              </Link>
              <Link to="/inspection" className="text-[#FAF5EC]/85 hover:text-[#F2B134] transition-colors">
                Quality Inspection
              </Link>
              <Link to="/customer-service" className="text-[#FAF5EC]/85 hover:text-[#F2B134] transition-colors">
                Customer Service
              </Link>
              <Link to="/privacy-policy" className="text-[#FAF5EC]/85 hover:text-[#F2B134] transition-colors">
                Privacy Policy
              </Link>
            </div>
          </div>

          <div className="md:col-span-3 flex flex-col justify-between gap-3 md:items-end">
            <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 text-[11px] text-[#FAF5EC]/85">
              <ShieldCheck className="w-4 h-4 text-[#28B49E] shrink-0" strokeWidth={2} />
              <span>50/50 Escrow &amp; Courier Pipeline</span>
            </div>
            <Link
              to="/list-product"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F2B134] hover:text-white transition-colors group"
            >
              <span>Earn from idle gear</span>
              <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>
        </div>

        <div className="pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#FAF5EC]/55">
          <span>Verified Hyperlocal Gear Rentals</span>
          <span>2.5% Platform Protection Fee • 97.5% Owner Payout</span>
        </div>
      </div>
    </footer>
  );
}
