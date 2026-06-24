export const AI_FLOAT_CONFIG_KEY = 'ui.ai.float.enabled';

export function isBooleanConfigKey(key: string) {
  return key === AI_FLOAT_CONFIG_KEY;
}

export function formatConfigValue(key: string, value: unknown) {
  if (isBooleanConfigKey(key)) return value === true || value === 'true';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

export function parseConfigValue(key: string, value: unknown) {
  if (isBooleanConfigKey(key)) return value === true;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}
