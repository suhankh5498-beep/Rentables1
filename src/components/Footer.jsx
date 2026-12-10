import React from 'react';
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="bg-[#14505C] text-[#FAF5EC] mt-auto border-t border-white/15">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-white p-1 flex items-center justify-center">
            <img
              src="/assets/rentables-logo.png"
              alt="Rentables"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <span className="font-heading font-extrabold tracking-tight block">RENTABLES</span>
            <span className="text-[11px] text-[#FAF5EC]/75">
              Access Over Ownership • Verified Two-Stage Quality & Courier Pipeline
            </span>
          </div>
        </div>
        <div className="flex items-center gap-5 text-[#FAF5EC]/85 font-semibold flex-wrap justify-center">
          <Link to="/browse" className="hover:text-[#F2B134]">
            Browse Gear
          </Link>
          <Link to="/owner" className="hover:text-[#F2B134]">
            List Your Product
          </Link>
          <Link to="/kyc" className="hover:text-[#F2B134]">
            Aadhaar KYC
          </Link>
          <Link to="/renter" className="hover:text-[#F2B134]">
            My Rentals
          </Link>
          <Link to="/inspection" className="hover:text-[#F2B134]">
            Inspection
          </Link>
          <Link to="/customer-service" className="hover:text-[#F2B134]">
            Customer Service
          </Link>
          <Link to="/privacy-policy" className="hover:text-[#F2B134]">
            Privacy Policy
          </Link>
        </div>
      </div>
    </footer>
  );
}
