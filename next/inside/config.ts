// What the inside reaches by default: a setting, named here and nowhere else. A folder's hosts are
// always a list, from its profile entry or from this setting; nothing assumes any one host.

/** The hosts a new folder is kept at unless the person chose others: for now, the test copy of services' host-next. */
export const HOSTS: readonly string[] = ['https://host-next-production.up.railway.app']
