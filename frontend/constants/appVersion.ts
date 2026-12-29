import pkg from '../package.json';

/** Single source of truth for the DB Studio Pro application version (from frontend/package.json). */
export const APP_VERSION: string = pkg.version;
export const APP_VERSION_TAG = `v${APP_VERSION}`;
export const APP_VERSION_PRO = `${APP_VERSION} Pro`;
