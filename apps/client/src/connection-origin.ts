export function originFromAddress(address: string | null) {
  return address ? new URL(address).origin : null;
}
