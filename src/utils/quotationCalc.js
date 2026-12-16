const n = (v, fallback = 0) => {
  const x = parseFloat(v);
  return Number.isNaN(x) ? fallback : x;
};
const clamp0 = (x) => Math.max(0, x);

/** Registration: 1% of total up to ₹30 L, flat ₹30,000 above that. */
export const autoRegistration = (total) => (total <= 3_000_000 ? total * 0.01 : 30_000);

/**
 * @param f  form values (strings): plotSize, ratePerSqFt, bookingAmount, loanAmount,
 *           stampDutyPercent, legalFees, mutation, agreement, dataEntry, societyCharges
 * @param opts
 *   downPaymentPercent  number (e.g. 30)
 *   manualDownPayment   string | null — set once the user typed a down payment
 *   totalOverride       string | null — set once the user edited "Total Plot Amount"
 *
 * total       = size × rate
 * down        = total × down% − booking          (unless typed by hand)
 * loan        = typed by hand (optional, 0 if empty)
 * balance     = total − booking − down − loan    (EMI is worked out on this)
 * stampReg    = stamp duty + registration
 * adminCharges= legal + mutation + agreement + data entry + society
 * adminTotal  = stampReg + adminCharges          (what older quotations call "admin total")
 * finalTotal  = total + adminTotal
 */
export function calculate(f, { downPaymentPercent = 20, manualDownPayment = null, totalOverride = null } = {}) {
  const size = n(f.plotSize);
  const rate = n(f.ratePerSqFt);
  const booking = n(f.bookingAmount);
  const sdPct = n(f.stampDutyPercent, 6);

  const total = totalOverride != null && totalOverride !== '' ? n(totalOverride) : size * rate;

  let down;
  if (manualDownPayment != null) down = n(manualDownPayment);
  else if (total > 0) down = clamp0(total * (downPaymentPercent / 100) - booking);
  else down = 0;

  const loan = clamp0(n(f.loanAmount));
  const balance = clamp0(total - booking - down - loan);

  const stampDuty = (total * sdPct) / 100;
  const registration = autoRegistration(total);
  const stampReg = stampDuty + registration;
  const adminCharges =
    n(f.legalFees) + n(f.mutation) + n(f.agreement) + n(f.dataEntry) + n(f.societyCharges);
  const adminTotal = stampReg + adminCharges;

  return {
    total, down, loan, balance, stampDuty, registration, stampReg, adminCharges, adminTotal,
    finalTotal: total + adminTotal,
  };
}

export const round0 = (x) => String(Math.round(x));
