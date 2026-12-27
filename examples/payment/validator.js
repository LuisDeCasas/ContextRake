export function canPay(amount, available, overdraftEnabled) {
  return amount > 0 && (amount <= available || overdraftEnabled)
}
