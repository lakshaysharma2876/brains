export function isOwnerPortalEnabled() {
  return process.env.ENABLE_MISTY_OWNER_PORTAL === "1";
}
