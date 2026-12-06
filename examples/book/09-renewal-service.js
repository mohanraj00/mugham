const dates = ['2026-05-06', '2026-05-20', '2026-06-03'];

export function loanService() {
  let renewals = 0;
  return {
    get due() { return dates[renewals]; },
    renew(tool, args) {
      if (tool !== 'loan.renew' || args.loan_id !== 'L-1' || renewals === dates.length - 1) {
        return { ok: false, message: 'The service cannot renew this loan.' };
      }
      renewals += 1;
      return { ok: true, message: `Return Tide tables by ${dates[renewals]}.`, reference: `R-${renewals}` };
    },
  };
}
