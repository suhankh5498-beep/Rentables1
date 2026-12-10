import React from 'react';
import { Link } from 'react-router-dom';

const STEPS = [
  { id: 1, label: '1. BAG', to: '/cart' },
  { id: 2, label: '2. DELIVERY & DATES' },
  { id: 3, label: '3. PAYMENT' }
];

export default function CheckoutStepper({ activeStep = 1, onStepClick }) {
  return (
    <div className="bg-white border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3.5 flex items-center justify-center gap-2 sm:gap-5 text-[11px] sm:text-xs font-extrabold tracking-wider">
        {STEPS.map((step, idx) => {
          const isActive = activeStep === step.id;
          const isDone = activeStep > step.id;
          const pillClass = isActive
            ? 'text-[#134252] border-b-2 border-[#28B49E] pb-1'
            : isDone
            ? 'text-[#28B49E] hover:text-[#134252] cursor-pointer'
            : 'text-slate-400';

          return (
            <React.Fragment key={step.id}>
              {step.to && isDone ? (
                <Link to={step.to} className={pillClass}>
                  ✓ {step.label}
                </Link>
              ) : onStepClick && isDone ? (
                <button
                  type="button"
                  onClick={() => onStepClick(step.id)}
                  className={pillClass}
                >
                  ✓ {step.label}
                </button>
              ) : (
                <span className={pillClass}>{step.label}</span>
              )}
              {idx < STEPS.length - 1 && (
                <span className="w-6 sm:w-12 h-[1px] bg-slate-300" aria-hidden="true" />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
