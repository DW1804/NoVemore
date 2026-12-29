export function allowedAccount(lock, grant, account) {
  if (!account) return false;
  if (!lock) return true;
  return grant?.epoch === lock && grant.userId === account.id;
}

export function lockNotice(lock, grant, revoked) {
  if (!lock || grant?.epoch === lock) return null;
  return revoked === lock ? 'revoked' : 'pending';
}
